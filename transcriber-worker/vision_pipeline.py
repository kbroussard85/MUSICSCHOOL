"""Vision branch: OpenCV + MediaPipe Hands onset-synced fretboard & picking tracker."""

from __future__ import annotations

import importlib.util
import logging
import math
import os
import shutil
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from schemas import NeckCalibration, NeckPoint

logger = logging.getLogger("transcriber-worker.vision")

HAND_LANDMARKER_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/1/hand_landmarker.task"
)
DEFAULT_MODEL_PATH = Path(__file__).resolve().parent / "models" / "hand_landmarker.task"


def ensure_hand_landmarker_model(model_path: Optional[Path] = None) -> Path:
    """Return the local hand_landmarker.task path, downloading it automatically if absent."""
    env_override = os.getenv("HAND_LANDMARKER_MODEL_PATH", "").strip()
    target = (
        Path(model_path)
        if model_path is not None
        else (Path(env_override) if env_override else DEFAULT_MODEL_PATH)
    )

    if target.exists() and target.stat().st_size > 100_000:
        return target

    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(".task.tmp")
    logger.info("Downloading MediaPipe HandLandmarker model to %s ...", target)

    try:
        with urllib.request.urlopen(HAND_LANDMARKER_MODEL_URL, timeout=30) as resp:
            with tmp_path.open("wb") as out:
                shutil.copyfileobj(resp, out)
        if not tmp_path.exists() or tmp_path.stat().st_size <= 100_000:
            raise RuntimeError("Downloaded hand_landmarker.task file is unexpectedly small or empty.")
        os.replace(tmp_path, target)
        logger.info(
            "Saved hand_landmarker.task (%.2f MB) to %s",
            target.stat().st_size / (1024 * 1024),
            target,
        )
        return target
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


@dataclass
class OnsetVisionHint:
    onset_sec: float
    fret_zone: Optional[int] = None
    fret_min: Optional[int] = None
    fret_max: Optional[int] = None
    eta_mean: Optional[float] = None  # signed perpendicular cross-neck coordinate
    fret_confidence: float = 0.0
    picking_tag: Optional[str] = None  # "tap" | "sweep" | "alt_pick"


def map_to_neck_frame(
    point: NeckPoint,
    calibration: NeckCalibration,
) -> Tuple[float, float, int]:
    """Project a normalized hand point onto the calibrated nut-to-bridge frame (xi, eta).

    Inverts equal-temperament guitar fret spacing: f(xi) = -12 * log2(1 - xi).
    Returns (xi, signed_eta, estimated_fret_0_to_max).
    """
    vx = calibration.bridge.x - calibration.nut.x
    vy = calibration.bridge.y - calibration.nut.y
    seg_len_sq = vx * vx + vy * vy
    if seg_len_sq < 1e-9:
        return 0.0, 1.0, 0

    px = point.x - calibration.nut.x
    py = point.y - calibration.nut.y
    t = max(0.0, min(1.0, (px * vx + py * vy) / seg_len_sq))

    seg_len = math.sqrt(seg_len_sq)
    # Signed cross-neck coordinate eta (positive/negative indicates low vs high string side)
    eta = (px * vy - py * vx) / seg_len

    max_fret = calibration.maxFret or 24
    max_ratio = 1.0 - (2.0 ** (-max_fret / 12.0))
    xi = min(0.9999, t * max_ratio)
    raw_fret = -12.0 * math.log2(max(1e-6, 1.0 - xi))
    estimated_fret = int(max(0, min(max_fret, round(raw_fret))))
    return xi, eta, estimated_fret


def project_to_fret(
    point: NeckPoint,
    calibration: NeckCalibration,
) -> Tuple[int, float]:
    """Backward-compatible helper returning (estimated_fret, abs_eta)."""
    _xi, eta, estimated_fret = map_to_neck_frame(point, calibration)
    return estimated_fret, abs(eta)


def classify_picking_hand(
    right_hand_trajectory: List[Tuple[float, NeckPoint]],
    calibration: Optional[NeckCalibration],
) -> Optional[str]:
    """Flag tapping vs. sweeping vs. alternate picking from right-hand landmark motion."""
    if not right_hand_trajectory:
        return None

    if calibration is not None:
        # Check if right hand crosses onto the fretboard zone (unclamped 0.18 <= raw_t <= 0.88)
        vx = calibration.bridge.x - calibration.nut.x
        vy = calibration.bridge.y - calibration.nut.y
        seg_len_sq = vx * vx + vy * vy
        if seg_len_sq >= 1e-9:
            for _t, pt in right_hand_trajectory:
                px = pt.x - calibration.nut.x
                py = pt.y - calibration.nut.y
                raw_t = (px * vx + py * vy) / seg_len_sq
                _, perp_dist = project_to_fret(pt, calibration)
                if 0.18 <= raw_t <= 0.88 and perp_dist < 0.14:
                    return "tap"

    if len(right_hand_trajectory) < 3:
        return "alt_pick"

    dys = [
        b[1].y - a[1].y
        for a, b in zip(right_hand_trajectory, right_hand_trajectory[1:])
    ]
    dxs = [
        b[1].x - a[1].x
        for a, b in zip(right_hand_trajectory, right_hand_trajectory[1:])
    ]
    total_y = sum(abs(dy) for dy in dys)
    net_y = abs(sum(dys))
    net_x = abs(sum(dxs))

    # Continuous diagonal monotonic motion across strings => sweep
    if total_y > 0.035 and (net_y / max(1e-6, total_y)) > 0.82 and net_x > 0.008:
        return "sweep"

    # Rapid direction flips near pick zone => alt picking
    sign_flips = sum(
        1 for a, b in zip(dys, dys[1:]) if (a > 0.002 and b < -0.002) or (a < -0.002 and b > 0.002)
    )
    if sign_flips >= 1:
        return "alt_pick"
    return None


def analyze_video_at_onsets(
    video_mp4: Optional[Path],
    onset_times_sec: List[float],
    calibration: Optional[NeckCalibration],
) -> Dict[int, OnsetVisionHint]:
    """Sample MediaPipe Tasks HandLandmarker strictly around detected note onsets."""
    if not video_mp4 or not video_mp4.exists():
        return {}
    if not (
        importlib.util.find_spec("cv2")
        and importlib.util.find_spec("mediapipe")
    ):
        return {}

    import cv2  # type: ignore
    import mediapipe as mp  # type: ignore
    from mediapipe.tasks import python as mp_python  # type: ignore
    from mediapipe.tasks.python import vision  # type: ignore

    model_file = ensure_hand_landmarker_model()
    options = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(model_file)),
        running_mode=vision.RunningMode.IMAGE,
        num_hands=2,
        min_hand_detection_confidence=0.45,
        min_hand_presence_confidence=0.45,
        min_tracking_confidence=0.45,
    )

    cap = cv2.VideoCapture(str(video_mp4))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_cache: Dict[int, Any] = {}
    hints: Dict[int, OnsetVisionHint] = {}

    try:
        with vision.HandLandmarker.create_from_options(options) as landmarker:
            for idx, onset_sec in enumerate(onset_times_sec):
                right_traj: List[Tuple[float, NeckPoint]] = []
                fret_samples: List[Tuple[int, float, float]] = []  # (fret, eta, conf)

                # Sample every 5th frame (frame_idx % 5 == 0) around onset for CPU speed
                for offset in (-5, 0, 5):
                    raw_idx = max(0, int(round(onset_sec * fps)) + offset)
                    frame_idx = (raw_idx // 5) * 5

                    if frame_idx in frame_cache:
                        res = frame_cache[frame_idx]
                    else:
                        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
                        ok, frame = cap.read()
                        if not ok:
                            frame_cache[frame_idx] = None
                            continue
                        h, w = frame.shape[:2]
                        if w > 640:
                            scale = 640.0 / float(w)
                            frame = cv2.resize(
                                frame,
                                (640, max(1, int(round(h * scale)))),
                                interpolation=cv2.INTER_AREA,
                            )
                        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                        res = landmarker.detect(mp_image)
                        frame_cache[frame_idx] = res

                    if not res or not res.hand_landmarks or not res.handedness:
                        continue

                    for landmarks, handedness in zip(
                        res.hand_landmarks, res.handedness
                    ):
                        if not handedness or len(landmarks) < 21:
                            continue
                        label = (handedness[0].category_name or "").lower()
                        if label == "left" and calibration is not None:
                            # Use all 4 fretting fingertips (index, middle, ring, pinky)
                            for tip_idx in (8, 12, 16, 20):
                                tip = landmarks[tip_idx]
                                pt = NeckPoint(
                                    x=max(0.0, min(1.0, float(tip.x))),
                                    y=max(0.0, min(1.0, float(tip.y))),
                                )
                                _xi, eta, fret = map_to_neck_frame(pt, calibration)
                                conf = max(0.0, 1.0 - abs(eta) * 4.0)
                                fret_samples.append((fret, eta, conf))
                        elif label == "right":
                            index_tip = landmarks[8]
                            wrist = landmarks[0]
                            pick_pt = NeckPoint(
                                x=max(0.0, min(1.0, float((index_tip.x + wrist.x) * 0.5))),
                                y=max(0.0, min(1.0, float((index_tip.y + wrist.y) * 0.5))),
                            )
                            right_traj.append((onset_sec + offset / fps, pick_pt))

                fret_zone = None
                fret_min = None
                fret_max = None
                eta_mean = None
                fret_conf = 0.0
                if fret_samples:
                    frets = [f for f, _, _ in fret_samples]
                    fret_zone = int(round(sum(frets) / len(frets)))
                    fret_min = min(frets)
                    fret_max = max(frets)
                    eta_mean = sum(e for _, e, _ in fret_samples) / len(fret_samples)
                    fret_conf = sum(c for _, _, c in fret_samples) / len(fret_samples)

                picking_tag = classify_picking_hand(right_traj, calibration)
                hints[idx] = OnsetVisionHint(
                    onset_sec=onset_sec,
                    fret_zone=fret_zone,
                    fret_min=fret_min,
                    fret_max=fret_max,
                    eta_mean=eta_mean,
                    fret_confidence=max(0.0, min(1.0, fret_conf)),
                    picking_tag=picking_tag,
                )
    finally:
        cap.release()

    return hints
