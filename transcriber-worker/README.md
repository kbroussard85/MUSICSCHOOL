# Nxt Stage Music — Self-Hosted Python Transcription Worker

FastAPI microservice running open-source audio + computer vision models locally (CUDA GPU, Apple Silicon MPS, or CPU) to generate structured JSON scores and MusicXML for the Next.js `/transcriber` studio.

## 1. Install System Binaries (Windows)

```powershell
winget install Gyan.FFmpeg
winget install yt-dlp.yt-dlp
```

On macOS: `brew install ffmpeg yt-dlp`.

## 2. Create Virtual Environment & Install Core Deps

```powershell
cd transcriber-worker
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### Optional Open-Source ML Weights

```powershell
# Default Python 3.12 guitar transcription + guitar stem separation
pip install basic-pitch demucs torch
```

Set `TRANSCRIBER_MODEL` to `auto` (default), `basic_pitch`, `fretnet`, or `muscriptor`.

## 3. Run the Worker Locally

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Verify installed backends and compute device at `http://127.0.0.1:8000/health`.

## 4. Next.js Environment Variables

Add these to your root/web `.env`:

```env
TRANSCRIBER_WORKER_URL="http://127.0.0.1:8000"
TRANSCRIBER_WEBHOOK_SECRET="your-shared-secret"
```

## 5. Run Standalone Self-Test (No GPU Required)

```powershell
python test_pipeline.py
```
