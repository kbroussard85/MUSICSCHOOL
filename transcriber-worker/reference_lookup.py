"""Optional public web tab reference lookup (zero paid APIs / no API keys required)."""

from __future__ import annotations

import html
import logging
import re
import urllib.parse
from typing import Any, Dict, Optional

import httpx

logger = logging.getLogger("transcriber-worker.reference")


def lookup_song_reference(query: Optional[str]) -> Optional[Dict[str, Any]]:
    """Look up public tab metadata for known songs (e.g., 'Slipknot! - Grateful Dead').

    Returns a compact reference prior dictionary or None when query is blank/offline.
    Never raises so original riffs and offline runs keep working seamlessly.
    """
    if not query or not query.strip():
        return None
    cleaned = query.strip()

    # 1. Try Songsterr public JSON search endpoint
    try:
        pattern = urllib.parse.quote(cleaned)
        url = f"https://www.songsterr.com/a/ra/songs.json?pattern={pattern}"
        with httpx.Client(timeout=4.0, follow_redirects=True) as client:
            res = client.get(url, headers={"User-Agent": "NxtStageMusicTranscriber/1.0"})
            if res.status_code == 200:
                items = res.json()
                if isinstance(items, list) and len(items) > 0:
                    top = items[0]
                    song_id = top.get("id")
                    artist_name = (
                        top.get("artist", {}).get("name")
                        if isinstance(top.get("artist"), dict)
                        else str(top.get("artist", ""))
                    )
                    title = str(top.get("title", cleaned))
                    tracks = top.get("tracks") or []
                    track_names = [
                        str(t.get("name", ""))
                        for t in tracks[:6]
                        if isinstance(t, dict) and t.get("name")
                    ]
                    return {
                        "query": cleaned,
                        "source": "songsterr",
                        "matchedTitle": title,
                        "matchedArtist": artist_name,
                        "referenceUrl": (
                            f"https://www.songsterr.com/a/wa/song?id={song_id}"
                            if song_id
                            else f"https://www.songsterr.com/?pattern={pattern}"
                        ),
                        "trackCount": len(tracks),
                        "tracks": track_names,
                    }
    except Exception as exc:
        logger.warning("Songsterr lookup skipped for %r: %s", cleaned, exc)

    # 2. Fallback: DuckDuckGo HTML public search for tab reference link
    try:
        ddg_q = urllib.parse.quote(f"{cleaned} guitar tab")
        ddg_url = f"https://html.duckduckgo.com/html/?q={ddg_q}"
        with httpx.Client(timeout=4.0, follow_redirects=True) as client:
            res = client.get(ddg_url, headers={"User-Agent": "Mozilla/5.0"})
            if res.status_code == 200:
                match = re.search(
                    r'class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
                    res.text,
                    flags=re.IGNORECASE | re.DOTALL,
                )
                if match:
                    href = html.unescape(match.group(1))
                    snippet_title = re.sub(r"<[^>]+>", "", html.unescape(match.group(2))).strip()
                    return {
                        "query": cleaned,
                        "source": "duckduckgo",
                        "matchedTitle": snippet_title or cleaned,
                        "matchedArtist": "",
                        "referenceUrl": href,
                        "trackCount": 0,
                        "tracks": [],
                    }
    except Exception as exc:
        logger.warning("DuckDuckGo tab fallback skipped for %r: %s", cleaned, exc)

    return None
