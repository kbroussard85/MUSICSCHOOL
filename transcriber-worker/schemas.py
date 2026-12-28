"""Pydantic v2 data contract mirroring apps/web/src/lib/transcriber/types.ts."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional, Tuple
from pydantic import BaseModel, Field

TechniqueTag = Literal[
    "bend",
    "vibrato",
    "hammer_on",
    "pull_off",
    "tap",
    "sweep",
    "slide",
    "alt_pick",
]

DurationValue = Literal[1, 2, 4, 8, 16, 32]
JobStatus = Literal["QUEUED", "PROCESSING", "READY", "FAILED", "error"]


class NeckPoint(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0, description="Normalized x coordinate (0..1)")
    y: float = Field(..., ge=0.0, le=1.0, description="Normalized y coordinate (0..1)")


class NeckCalibration(BaseModel):
    nut: NeckPoint
    bridge: NeckPoint
    maxFret: int = Field(default=24, ge=12, le=27)


class ScoreNote(BaseModel):
    string: int = Field(..., ge=1, le=6, description="1 = high E, 6 = low E")
    fret: int = Field(..., ge=0, le=24)
    midiPitch: int = Field(..., ge=0, le=127)
    velocity: float = Field(default=0.85, ge=0.0, le=1.0)
    bendCents: Optional[float] = Field(default=None, ge=0.0, le=600.0)
    techniques: List[TechniqueTag] = Field(default_factory=list)
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class ScoreEvent(BaseModel):
    id: str
    beatOffset: float = Field(..., ge=0.0)
    duration: DurationValue = 8
    dotted: bool = False
    isRest: bool = False
    startMs: int = Field(..., ge=0)
    endMs: int = Field(..., ge=0)
    notes: List[ScoreNote] = Field(default_factory=list)


class ScoreMeasure(BaseModel):
    index: int = Field(..., ge=0)
    timeSignature: Tuple[int, int] = (4, 4)
    bpm: float = Field(default=120.0, gt=20.0, lt=360.0)
    startMs: int = Field(..., ge=0)
    endMs: int = Field(..., ge=0)
    events: List[ScoreEvent] = Field(default_factory=list)


class TranscriptionScorePayload(BaseModel):
    title: str
    syncOffsetMs: int = 0
    tuning: List[str] = Field(
        default_factory=lambda: ["E2", "A2", "D3", "G3", "B3", "E4"]
    )
    neckCalibration: Optional[NeckCalibration] = None
    referenceInfo: Optional[Dict[str, Any]] = None
    measures: List[ScoreMeasure] = Field(default_factory=list)


class TranscribeRequest(BaseModel):
    jobId: Optional[str] = None
    scoreId: Optional[str] = None
    title: str = "Untitled Transcription"
    sourceUrl: Optional[str] = None
    localPath: Optional[str] = None
    neckCalibration: Optional[NeckCalibration] = None
    tuning: List[str] = Field(
        default_factory=lambda: ["E2", "A2", "D3", "G3", "B3", "E4"]
    )
    isolateGuitar: bool = True
    songReference: Optional[str] = None
    webhookUrl: Optional[str] = None
    callbackToken: Optional[str] = None


class CalibrateRequest(BaseModel):
    neckCalibration: NeckCalibration


class JobStatusResponse(BaseModel):
    jobId: str
    scoreId: Optional[str] = None
    status: JobStatus
    progress: int = Field(default=0, ge=0, le=100)
    stageMessage: str = "Queued"
    error: Optional[str] = None
    result: Optional[TranscriptionScorePayload] = None
    musicXml: Optional[str] = None
