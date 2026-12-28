"""FastAPI transcription worker microservice for Nxt Stage Music."""

from __future__ import annotations

import json
import logging
import os
import shutil
import tempfile
import threading
import traceback
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("transcriber-worker")

from audio_pipeline import (
    apply_guitar_bandpass,
    check_audio_dependencies,
    detect_beats_and_meter,
    detect_compute_device,
    extract_notes_and_f0,
    ingest_media,
    isolate_guitar_stem,
)
from fusion import fuse_to_score
from musicxml_export import score_to_musicxml
from reference_lookup import lookup_song_reference
from schemas import (
    CalibrateRequest,
    JobStatusResponse,
    NeckCalibration,
    TranscribeRequest,
)
from vision_pipeline import analyze_video_at_onsets

app = FastAPI(title="Nxt Stage Music — Transcriber Worker", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        os.getenv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000"),
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory job store (for cached fast re-calibration without re-running Demucs)
_JOBS: Dict[str, Dict[str, Any]] = {}
_LOCK = threading.Lock()


def _push_webhook(webhook_url: Optional[str], token: Optional[str], payload: dict) -> None:
    if not webhook_url:
        return
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with httpx.Client(timeout=8.0) as client:
            client.post(webhook_url, json=payload, headers=headers)
    except Exception:
        pass


def _update_job(job_id: str, **fields: Any) -> Dict[str, Any]:
    with _LOCK:
        job = _JOBS[job_id]
        job.update(fields)
        snapshot = dict(job)
    if "progress" in fields or "stageMessage" in fields or "status" in fields:
        logger.info(
            "job=%s status=%s progress=%s%% stage=%s",
            job_id,
            snapshot.get("status"),
            snapshot.get("progress"),
            snapshot.get("stageMessage"),
        )
    return snapshot


def _run_pipeline(job_id: str, req: TranscribeRequest) -> None:
    work_dir = Path(tempfile.gettempdir()) / "nxt_stage_transcriber" / job_id
    device = detect_compute_device()

    try:
        source = req.sourceUrl or req.localPath
        if not source:
            raise ValueError("Provide either sourceUrl or localPath.")

        snap = _update_job(job_id, status="PROCESSING", progress=10, stageMessage="Downloading & splitting media")
        _push_webhook(req.webhookUrl, req.callbackToken, {
            "jobId": job_id, "scoreId": req.scoreId, "status": "PROCESSING",
            "progress": 10, "stageMessage": snap["stageMessage"],
        })

        audio_wav, video_mp4 = ingest_media(source, work_dir)

        ref_info = None
        if req.songReference and req.songReference.strip():
            _update_job(job_id, progress=18, stageMessage=f"Looking up tab reference: {req.songReference.strip()}")
            ref_info = lookup_song_reference(req.songReference.strip())
            if ref_info:
                logger.info("job=%s matched reference=%s (%s)", job_id, ref_info.get("matchedTitle"), ref_info.get("source"))

        if req.isolateGuitar:
            _update_job(job_id, progress=32, stageMessage=f"Isolating guitar stem (htdemucs_6s on {device})")
        else:
            _update_job(job_id, progress=32, stageMessage="Fast mode: skipping Demucs (already-isolated guitar)")
        guitar_wav = isolate_guitar_stem(
            audio_wav,
            work_dir,
            device=device,
            isolate_guitar=req.isolateGuitar,
        )

        _update_job(job_id, progress=45, stageMessage="Applying 80 Hz - 5 kHz guitar bandpass filter")
        filtered_wav = apply_guitar_bandpass(guitar_wav, work_dir, low_hz=80.0, high_hz=5000.0)

        _update_job(job_id, progress=58, stageMessage="Extracting note onsets & continuous pitch contours")
        notes = extract_notes_and_f0(filtered_wav)
        beat_grid = detect_beats_and_meter(filtered_wav)

        _update_job(job_id, progress=78, stageMessage="Tracking hands & neck fret zones (MediaPipe 640px, 1/5 frames)")
        onset_times = [n.onset_sec for n in notes]
        vision_hints = analyze_video_at_onsets(video_mp4, onset_times, req.neckCalibration)

        _update_job(job_id, progress=92, stageMessage="Fusing nuances & generating MusicXML")
        score = fuse_to_score(
            title=req.title,
            notes=notes,
            beat_grid=beat_grid,
            vision_hints=vision_hints,
            tuning=req.tuning,
            calibration=req.neckCalibration,
        )
        if ref_info is not None:
            score.referenceInfo = ref_info
        music_xml = score_to_musicxml(score)

        # Cache artifacts for instant re-calibration via POST /calibrate/{job_id}
        _update_job(
            job_id,
            status="READY",
            progress=100,
            stageMessage="Transcription ready",
            result=score,
            musicXml=music_xml,
            _cached_notes=notes,
            _cached_beat_grid=beat_grid,
            _cached_video=video_mp4,
            _cached_tuning=req.tuning,
            _cached_title=req.title,
        )

        _push_webhook(req.webhookUrl, req.callbackToken, {
            "jobId": job_id,
            "scoreId": req.scoreId,
            "status": "READY",
            "progress": 100,
            "stageMessage": "Transcription ready",
            "result": score.model_dump(),
            "musicXml": music_xml,
        })
    except Exception as exc:
        tb = traceback.format_exc()
        msg = f"{exc}\n{tb[-1200:]}"
        logger.exception("job=%s failed: %s", job_id, exc)
        _update_job(job_id, status="error", progress=100, stageMessage="Pipeline error", error=msg)
        _push_webhook(req.webhookUrl, req.callbackToken, {
            "jobId": job_id,
            "scoreId": req.scoreId,
            "status": "error",
            "progress": 100,
            "stageMessage": "Pipeline error",
            "error": msg,
        })


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "device": detect_compute_device(),
        "dependencies": check_audio_dependencies(),
        "activeModel": os.getenv("TRANSCRIBER_MODEL", "auto"),
    }


@app.post("/transcribe", response_model=JobStatusResponse, status_code=202)
def start_transcription(req: TranscribeRequest) -> JobStatusResponse:
    job_id = req.jobId or str(uuid.uuid4())
    with _LOCK:
        _JOBS[job_id] = {
            "jobId": job_id,
            "scoreId": req.scoreId,
            "status": "QUEUED",
            "progress": 0,
            "stageMessage": "Queued",
            "error": None,
            "result": None,
            "musicXml": None,
        }

    thread = threading.Thread(target=_run_pipeline, args=(job_id, req), daemon=True)
    thread.start()
    return JobStatusResponse(
        jobId=job_id,
        scoreId=req.scoreId,
        status="QUEUED",
        progress=0,
        stageMessage="Queued",
    )


@app.post("/transcribe-file", response_model=JobStatusResponse, status_code=202)
def start_transcription_file(
    file: UploadFile = File(...),
    title: str = Form("Local Video Study"),
    neckCalibration: Optional[str] = Form(None),
    tuning: Optional[str] = Form(None),
    isolateGuitar: bool = Form(True),
    songReference: Optional[str] = Form(None),
) -> JobStatusResponse:
    """Accept a local video file directly via multipart/form-data (no paid APIs or webhooks needed)."""
    job_id = str(uuid.uuid4())
    work_dir = Path(tempfile.gettempdir()) / "nxt_stage_transcriber" / job_id
    work_dir.mkdir(parents=True, exist_ok=True)

    original_name = file.filename or "upload.mp4"
    suffix = Path(original_name).suffix or ".mp4"
    saved_path = work_dir / f"upload{suffix}"

    with saved_path.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    logger.info("job=%s received local file=%s saved_to=%s", job_id, original_name, saved_path)

    parsed_cal: Optional[NeckCalibration] = None
    if neckCalibration:
        try:
            parsed_cal = NeckCalibration.model_validate(json.loads(neckCalibration))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid neckCalibration JSON: {exc}") from exc

    parsed_tuning: List[str] = ["E2", "A2", "D3", "G3", "B3", "E4"]
    if tuning:
        try:
            raw_tuning = json.loads(tuning)
            if isinstance(raw_tuning, list) and len(raw_tuning) == 6:
                parsed_tuning = [str(t) for t in raw_tuning]
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid tuning JSON: {exc}") from exc

    req = TranscribeRequest(
        jobId=job_id,
        title=title.strip() or Path(original_name).stem or "Local Video Study",
        localPath=str(saved_path),
        neckCalibration=parsed_cal,
        tuning=parsed_tuning,
        isolateGuitar=isolateGuitar,
        songReference=songReference.strip() if songReference and songReference.strip() else None,
    )

    with _LOCK:
        _JOBS[job_id] = {
            "jobId": job_id,
            "scoreId": None,
            "status": "QUEUED",
            "progress": 0,
            "stageMessage": "Uploaded local video — queued",
            "error": None,
            "result": None,
            "musicXml": None,
        }

    thread = threading.Thread(target=_run_pipeline, args=(job_id, req), daemon=True)
    thread.start()
    return JobStatusResponse(
        jobId=job_id,
        scoreId=None,
        status="QUEUED",
        progress=0,
        stageMessage="Uploaded local video — queued",
    )


@app.get("/status/{job_id}", response_model=JobStatusResponse)
def get_status(job_id: str) -> JobStatusResponse:
    with _LOCK:
        job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return JobStatusResponse(
        jobId=job["jobId"],
        scoreId=job.get("scoreId"),
        status=job["status"],
        progress=job["progress"],
        stageMessage=job["stageMessage"],
        error=job.get("error"),
        result=job.get("result"),
        musicXml=job.get("musicXml"),
    )


@app.post("/calibrate/{job_id}", response_model=JobStatusResponse)
def recalibrate_neck(job_id: str, req: CalibrateRequest) -> JobStatusResponse:
    """Re-run vision fret mapping + DP fusion without re-running Demucs audio separation."""
    with _LOCK:
        job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    notes = job.get("_cached_notes")
    beat_grid = job.get("_cached_beat_grid")
    if notes is None or beat_grid is None:
        raise HTTPException(status_code=409, detail="Audio features not cached yet")

    calibration: NeckCalibration = req.neckCalibration
    video_mp4 = job.get("_cached_video")
    hints = analyze_video_at_onsets(video_mp4, [n.onset_sec for n in notes], calibration)
    score = fuse_to_score(
        title=job.get("_cached_title", "Untitled"),
        notes=notes,
        beat_grid=beat_grid,
        vision_hints=hints,
        tuning=job.get("_cached_tuning", ["E2", "A2", "D3", "G3", "B3", "E4"]),
        calibration=calibration,
    )
    music_xml = score_to_musicxml(score)
    _update_job(job_id, result=score, musicXml=music_xml, stageMessage="Re-calibrated")
    return JobStatusResponse(
        jobId=job_id,
        scoreId=job.get("scoreId"),
        status="READY",
        progress=100,
        stageMessage="Re-calibrated",
        result=score,
        musicXml=music_xml,
    )
