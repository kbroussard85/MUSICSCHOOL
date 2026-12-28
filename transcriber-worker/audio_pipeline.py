"""Audio branch: yt-dlp + FFmpeg -> Demucs (htdemucs_6s) -> Basic Pitch / FretNet / MuScriptor -> Beat grid."""

from __future__ import annotations

import importlib.util
import os
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple


@dataclass
class RawNoteDetection:
    onset_sec: float
    offset_sec: float
    midi_pitch: int
    velocity: float
    onset_strength: float
    f0_contour_cents: List[float] = field(default_factory=list)
    f0_hop_sec: float = 0.0116
    string_hint: Optional[int] = None
    fret_hint: Optional[int] = None


@dataclass
class BeatGridResult:
    bpm: float
    beat_times_sec: List[float]
    downbeat_indices: List[int]
    time_signatures: List[Tuple[int, int]]


def _has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def _resolve_ffmpeg() -> Optional[str]:
    """Locate system ffmpeg on PATH, or fall back to imageio-ffmpeg's bundled binary."""
    system_bin = shutil.which("ffmpeg")
    if system_bin:
        return system_bin
    if _has_module("imageio_ffmpeg"):
        try:
            import imageio_ffmpeg  # type: ignore

            return imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            return None
    return None


def detect_compute_device() -> str:
    """Auto-detect CUDA, Apple Silicon MPS, or CPU."""
    if _has_module("torch"):
        try:
            import torch  # type: ignore

            if torch.cuda.is_available():
                return "cuda"
            if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                return "mps"
        except Exception:
            pass
    return "cpu"


def check_audio_dependencies() -> Dict[str, bool]:
    return {
        "ffmpeg": _resolve_ffmpeg() is not None,
        "yt_dlp": shutil.which("yt-dlp") is not None or _has_module("yt_dlp"),
        "demucs": shutil.which("demucs") is not None or _has_module("demucs"),
        "basic_pitch": _has_module("basic_pitch"),
        "fretnet": _has_module("fretnet"),
        "muscriptor": _has_module("muscriptor"),
        "librosa": _has_module("librosa"),
        "beat_this": _has_module("beat_this"),
        "madmom": _has_module("madmom"),
        "mediapipe": _has_module("mediapipe"),
        "cv2": _has_module("cv2"),
    }


def ingest_media(source_url_or_path: str, work_dir: Path) -> Tuple[Path, Optional[Path]]:
    """Download (if URL) and split source media into audio.wav (44.1kHz) + video.mp4 (30fps)."""
    work_dir.mkdir(parents=True, exist_ok=True)
    audio_wav = work_dir / "audio.wav"
    video_mp4 = work_dir / "video.mp4"

    is_url = source_url_or_path.startswith("http://") or source_url_or_path.startswith(
        "https://"
    )

    source_file = Path(source_url_or_path)
    if is_url:
        if not (shutil.which("yt-dlp") or _has_module("yt_dlp")):
            raise RuntimeError("yt-dlp is required to download URLs. Install via: pip install yt-dlp")
        raw_out = work_dir / "source.%(ext)s"
        cmd = [
            "yt-dlp",
            "-f",
            "bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[ext=mp4]/best",
            "-o",
            str(raw_out),
            source_url_or_path,
        ]
        subprocess.run(cmd, check=True)
        matches = list(work_dir.glob("source.*"))
        if not matches:
            raise RuntimeError("yt-dlp finished without creating a media file.")
        source_file = matches[0]

    ffmpeg_bin = _resolve_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError(
            "FFmpeg is not installed. Install via `pip install imageio-ffmpeg` or `winget install Gyan.FFmpeg`."
        )

    # Extract 44.1 kHz WAV for Demucs / transcription
    subprocess.run(
        [
            ffmpeg_bin, "-y", "-i", str(source_file),
            "-vn", "-acodec", "pcm_s16le", "-ar", "44100", "-ac", "2",
            str(audio_wav),
        ],
        check=True,
        capture_output=True,
    )

    # Normalize video stream to 30 fps MP4 for MediaPipe onset tracking
    has_video = True
    try:
        subprocess.run(
            [
                ffmpeg_bin, "-y", "-i", str(source_file),
                "-r", "30", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
                str(video_mp4),
            ],
            check=True,
            capture_output=True,
        )
    except subprocess.CalledProcessError:
        has_video = False

    return audio_wav, (video_mp4 if has_video and video_mp4.exists() else None)


def isolate_guitar_stem(
    audio_wav: Path,
    work_dir: Path,
    device: str = "cpu",
    isolate_guitar: bool = True,
) -> Path:
    """Isolate ONLY the guitar stem using Demucs 6-stem (htdemucs_6s).

    When isolate_guitar=False (Fast Mode for already-isolated guitar tracks), skips Demucs.
    """
    if not isolate_guitar:
        return audio_wav
    if not (_has_module("demucs") or shutil.which("demucs")):
        return audio_wav

    stem_out = work_dir / "stems"
    stem_out.mkdir(parents=True, exist_ok=True)
    cmd = [
        "demucs",
        "-n",
        "htdemucs_6s",
        "-d",
        device,
        "--out",
        str(stem_out),
        str(audio_wav),
    ]
    subprocess.run(cmd, check=True)

    guitar_candidates = list(stem_out.rglob("guitar.wav"))
    if guitar_candidates:
        return guitar_candidates[0]
    return audio_wav


def apply_guitar_bandpass(
    wav_path: Path,
    work_dir: Path,
    low_hz: float = 80.0,
    high_hz: float = 5000.0,
) -> Path:
    """Apply an 80 Hz - 5 kHz Butterworth bandpass filter to strip rumble and cymbal bleed."""
    if not (_has_module("soundfile") and _has_module("scipy")):
        return wav_path

    import numpy as np  # type: ignore
    import soundfile as sf  # type: ignore
    from scipy.signal import butter, sosfiltfilt  # type: ignore

    data, sr = sf.read(str(wav_path), always_2d=False)
    nyquist = float(sr) * 0.5
    low = max(10.0, min(low_hz, nyquist * 0.4))
    high = min(high_hz, nyquist * 0.95)
    if high <= low or len(data) < 32:
        return wav_path

    sos = butter(4, [low, high], btype="bandpass", fs=sr, output="sos")
    filtered = sosfiltfilt(sos, data, axis=0)
    filtered = np.clip(filtered, -1.0, 1.0).astype(np.float32)

    out_path = work_dir / "guitar_bandpass.wav"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out_path), filtered, sr)
    return out_path


def _extract_f0_and_onsets(guitar_wav: Path) -> Tuple[Optional[object], Optional[object], float, int]:
    """Extract continuous f0 contour (Hz) and percussive onset envelope via librosa."""
    if not _has_module("librosa"):
        return None, None, 0.0116, 22050
    import librosa  # type: ignore

    y, sr = librosa.load(str(guitar_wav), sr=22050, mono=True)
    hop_length = 256
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop_length)
    f0, _, _ = librosa.pyin(
        y,
        fmin=librosa.note_to_hz("E2"),
        fmax=librosa.note_to_hz("E6"),
        sr=sr,
        hop_length=hop_length,
    )
    return f0, onset_env, hop_length / sr, sr


def _run_basic_pitch(guitar_wav: Path) -> List[RawNoteDetection]:
    from basic_pitch.inference import predict  # type: ignore

    _model_output, _midi_data, note_events = predict(str(guitar_wav))
    f0, onset_env, hop_sec, _sr = _extract_f0_and_onsets(guitar_wav)
    import math
    import numpy as np  # type: ignore

    results: List[RawNoteDetection] = []
    for start_t, end_t, pitch_midi, amplitude, _pitch_bends in note_events:
        start_idx = int(round(start_t / hop_sec))
        end_idx = max(start_idx + 1, int(round(end_t / hop_sec)))

        onset_strength = 0.8
        if onset_env is not None and start_idx < len(onset_env):
            peak = float(np.max(onset_env[max(0, start_idx - 2) : min(len(onset_env), start_idx + 3)]))
            norm = float(np.percentile(onset_env, 95)) or 1.0
            onset_strength = max(0.0, min(1.0, peak / norm))

        contour_cents: List[float] = []
        if f0 is not None and start_idx < len(f0):
            slice_f0 = f0[start_idx : min(len(f0), end_idx)]
            base_hz = 440.0 * (2.0 ** ((pitch_midi - 69) / 12.0))
            for hz in slice_f0:
                if hz is not None and not np.isnan(hz) and hz > 0:
                    contour_cents.append(1200.0 * math.log2(float(hz) / base_hz))

        results.append(
            RawNoteDetection(
                onset_sec=float(start_t),
                offset_sec=float(end_t),
                midi_pitch=int(round(pitch_midi)),
                velocity=max(0.1, min(1.0, float(amplitude))),
                onset_strength=onset_strength,
                f0_contour_cents=contour_cents,
                f0_hop_sec=hop_sec,
            )
        )

    results.sort(key=lambda n: n.onset_sec)
    return results


def _run_fretnet_adapter(guitar_wav: Path) -> List[RawNoteDetection]:
    """Adapter hook for FretNet (guitar-transcription-continuous).

    Plug your installed FretNet checkpoint runner here to populate continuous
    pitch contours anchored directly to string_hint and fret_hint.
    """
    raise RuntimeError(
        "FretNet adapter selected, but the `fretnet` package/weights are not installed. "
        "See transcriber-worker/README.md or set TRANSCRIBER_MODEL=basic_pitch."
    )


def _run_muscriptor_adapter(guitar_wav: Path) -> List[RawNoteDetection]:
    """Adapter hook for Kyutai / open-source MuScriptor local weights."""
    raise RuntimeError(
        "MuScriptor adapter selected, but `muscriptor` is not installed. "
        "See transcriber-worker/README.md or set TRANSCRIBER_MODEL=basic_pitch."
    )


def _run_librosa_fallback(guitar_wav: Path) -> List[RawNoteDetection]:
    """Local Python 3.12 pitch/onset fallback using librosa onset_detect + pyin f0 contours."""
    import math
    import librosa  # type: ignore
    import numpy as np  # type: ignore

    y, sr = librosa.load(str(guitar_wav), sr=22050, mono=True)
    hop_length = 256
    hop_sec = hop_length / sr
    total_dur = float(len(y)) / sr if sr else 0.0

    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop_length)
    onset_frames = librosa.onset.onset_detect(
        onset_envelope=onset_env,
        sr=sr,
        hop_length=hop_length,
        backtrack=False,
        wait=4,
    )
    if len(onset_frames) == 0:
        return []

    f0, _, _ = librosa.pyin(
        y,
        fmin=librosa.note_to_hz("E2"),
        fmax=librosa.note_to_hz("E6"),
        sr=sr,
        hop_length=hop_length,
    )

    env_norm = float(np.percentile(onset_env, 95)) or 1.0
    results: List[RawNoteDetection] = []

    for i, start_frame in enumerate(onset_frames):
        start_idx = int(start_frame)
        end_idx = int(onset_frames[i + 1]) if i + 1 < len(onset_frames) else len(f0)
        end_idx = max(start_idx + 2, min(len(f0), end_idx))

        start_sec = start_idx * hop_sec
        end_sec = min(total_dur, end_idx * hop_sec) if total_dur > 0 else end_idx * hop_sec
        if end_sec - start_sec < 0.05:
            continue

        seg_f0 = f0[start_idx:end_idx]
        voiced = seg_f0[~np.isnan(seg_f0)] if seg_f0 is not None else np.array([])
        if len(voiced) == 0:
            continue

        # Use early voiced median pitch as the note anchor so bends show as post-onset rises
        head_voiced = voiced[: max(1, min(6, len(voiced)))]
        anchor_hz = float(np.median(head_voiced))
        if anchor_hz <= 0:
            continue
        pitch_midi = int(round(69.0 + 12.0 * math.log2(anchor_hz / 440.0)))
        if pitch_midi < 40 or pitch_midi > 88:
            continue

        base_hz = 440.0 * (2.0 ** ((pitch_midi - 69) / 12.0))
        contour_cents = [
            1200.0 * math.log2(float(hz) / base_hz)
            for hz in voiced
            if hz > 0
        ]

        peak = float(np.max(onset_env[max(0, start_idx - 2) : min(len(onset_env), start_idx + 3)]))
        onset_strength = max(0.0, min(1.0, peak / env_norm))

        seg_samples = y[int(start_sec * sr) : int(end_sec * sr)]
        rms = float(np.sqrt(np.mean(seg_samples ** 2))) if len(seg_samples) else 0.0
        velocity = max(0.25, min(1.0, rms * 4.5))

        results.append(
            RawNoteDetection(
                onset_sec=float(start_sec),
                offset_sec=float(end_sec),
                midi_pitch=pitch_midi,
                velocity=velocity,
                onset_strength=onset_strength,
                f0_contour_cents=contour_cents,
                f0_hop_sec=hop_sec,
            )
        )

    results.sort(key=lambda n: n.onset_sec)
    return results


def extract_notes_and_f0(guitar_wav: Path) -> List[RawNoteDetection]:
    """Run the configured transcription backend (auto -> basic_pitch -> librosa fallback)."""
    model = os.getenv("TRANSCRIBER_MODEL", "auto").strip().lower()

    if model == "fretnet":
        return _run_fretnet_adapter(guitar_wav)
    if model == "muscriptor":
        return _run_muscriptor_adapter(guitar_wav)
    if model == "librosa":
        if not _has_module("librosa"):
            raise RuntimeError("librosa is not installed. Install with: pip install librosa")
        return _run_librosa_fallback(guitar_wav)
    if model == "basic_pitch" or (model == "auto" and _has_module("basic_pitch")):
        if not _has_module("basic_pitch"):
            raise RuntimeError(
                "basic-pitch is not installed. Install with: pip install basic-pitch"
            )
        return _run_basic_pitch(guitar_wav)
    if model == "auto" and _has_module("librosa"):
        return _run_librosa_fallback(guitar_wav)

    raise RuntimeError(
        "No transcription model backend is installed. Install `librosa` or `basic-pitch` "
        "(see transcriber-worker/README.md)."
    )


def detect_beats_and_meter(audio_wav: Path) -> BeatGridResult:
    """Detect beat grid, tempo map, and downbeats via beat_this / madmom / librosa fallback."""
    if _has_module("beat_this"):
        try:
            from beat_this.inference import File2Beats  # type: ignore

            tracker = File2Beats(checkpoint_path="final0", device=detect_compute_device())
            beats, downbeats = tracker(str(audio_wav))
            beat_list = [float(b) for b in beats]
            if len(beat_list) >= 2:
                avg_ioi = sum(b - a for a, b in zip(beat_list, beat_list[1:])) / (
                    len(beat_list) - 1
                )
                bpm = 60.0 / max(0.2, avg_ioi)
                db_set = {round(float(d), 2) for d in downbeats}
                db_indices = [i for i, b in enumerate(beat_list) if round(b, 2) in db_set]
                if not db_indices:
                    db_indices = list(range(0, len(beat_list), 4))
                sigs = []
                for idx, start_i in enumerate(db_indices):
                    end_i = db_indices[idx + 1] if idx + 1 < len(db_indices) else len(beat_list)
                    sigs.append((max(2, min(12, end_i - start_i)), 4))
                return BeatGridResult(bpm=bpm, beat_times_sec=beat_list, downbeat_indices=db_indices, time_signatures=sigs)
        except Exception:
            pass

    if _has_module("librosa"):
        import librosa  # type: ignore

        y, sr = librosa.load(str(audio_wav), sr=22050, mono=True)
        tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
        bpm = float(tempo[0]) if hasattr(tempo, "__len__") else float(tempo)
        beat_times = [float(t) for t in librosa.frames_to_time(beat_frames, sr=sr)]
        db_indices = list(range(0, max(1, len(beat_times)), 4))
        return BeatGridResult(
            bpm=max(40.0, min(260.0, bpm or 120.0)),
            beat_times_sec=beat_times,
            downbeat_indices=db_indices,
            time_signatures=[(4, 4)] * len(db_indices),
        )

    return BeatGridResult(
        bpm=120.0,
        beat_times_sec=[],
        downbeat_indices=[0],
        time_signatures=[(4, 4)],
    )
