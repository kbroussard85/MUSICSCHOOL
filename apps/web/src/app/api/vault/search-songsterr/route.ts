import { NextResponse } from 'next/server';

/**
 * Decodes MIDI pitch numbers from Songsterr track metadata into a readable tuning name.
 */
function decodeTuning(tuning?: number[]): string {
  if (!tuning || !Array.isArray(tuning) || tuning.length === 0) {
    return 'Standard';
  }

  const str = tuning.join(',');

  // Standard 6-String Guitar Tunings
  if (str === '64,59,55,50,45,40') return 'E Standard';
  if (str === '64,59,55,50,45,38') return 'Drop D';
  if (str === '63,58,54,49,44,39') return 'Eb Standard (Half Step Down)';
  if (str === '63,58,54,49,44,37') return 'Drop C#';
  if (str === '62,57,53,48,43,38') return 'D Standard';
  if (str === '62,57,53,48,43,36') return 'Drop C';
  if (str === '60,55,51,46,41,36') return 'C Standard';
  if (str === '60,55,51,46,41,34') return 'Drop A#';
  if (str === '59,54,50,45,40,35') return 'B Standard (7-string low B)';

  // 4-String Bass Tunings
  if (str === '43,38,33,28') return 'E Standard Bass';
  if (str === '43,38,33,26') return 'Drop D Bass';
  if (str === '42,37,32,27') return 'Eb Standard Bass';
  if (str === '41,36,31,26') return 'D Standard Bass';

  // Fallback to primary root note
  const lowest = tuning[tuning.length - 1];
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  if (typeof lowest === 'number' && lowest >= 0 && lowest <= 127) {
    return `${noteNames[lowest % 12]} Tuning`;
  }

  return 'Custom Tuning';
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * GET /api/vault/search-songsterr?q={query}
 * Proxies live Songsterr song repertoire search with query sanitization, browser spoofing,
 * tuning detection, and CORS-friendly JSON responses.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');

    if (!query || query.trim().length === 0) {
      return NextResponse.json({ songs: [] });
    }

    const cleanQuery = query.trim().slice(0, 100);

    // Call Songsterr API with full browser headers to avoid 403 Forbidden
    const songsterrUrl = `https://www.songsterr.com/api/songs?pattern=${encodeURIComponent(cleanQuery)}`;
    
    const response = await fetch(songsterrUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.songsterr.com/',
      },
      next: { revalidate: 300 }, // Cache search results for 5 minutes
    });

    if (!response.ok) {
      console.warn(`[Songsterr Proxy] Upstream status: ${response.status} for query: ${cleanQuery}`);
      return NextResponse.json(
        { error: 'Songsterr search returned an upstream error', songs: [] },
        { status: response.status >= 500 ? 502 : 200 }
      );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      return NextResponse.json({ songs: [] });
    }

    // Transform Songsterr items into clean Vault song records
    const songs = data.slice(0, 20).map((item: any) => {
      const songId = item.songId || item.id;
      const artistName = typeof item.artist === 'string' ? item.artist : item.artist?.name || 'Unknown Artist';
      const title = item.title || 'Untitled';

      // Find primary guitar/bass tuning from tracks
      let detectedTuning = 'E Standard';
      const tracksList: string[] = [];

      if (Array.isArray(item.tracks)) {
        for (const t of item.tracks) {
          const trackName = t.name || t.instrument || 'Guitar Track';
          tracksList.push(trackName);

          if (t.tuning && Array.isArray(t.tuning) && detectedTuning === 'E Standard') {
            detectedTuning = decodeTuning(t.tuning);
          }
        }
      }

      const canonicalUrl = `https://www.songsterr.com/a/wsa/${slugify(artistName)}-${slugify(title)}-tab-s${songId}`;

      return {
        id: songId,
        songsterrId: songId,
        title,
        artist: artistName,
        tracks: tracksList.length > 0 ? tracksList : ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums'],
        tuning: detectedTuning,
        songsterrUrl: canonicalUrl,
        hasPlayer: item.hasPlayer ?? true,
        hasChords: item.hasChords ?? false,
      };
    });

    return NextResponse.json({ songs });
  } catch (err: any) {
    console.error('[Songsterr Proxy] Error:', err);
    return NextResponse.json(
      { error: 'Failed to search Songsterr repertoire', songs: [] },
      { status: 500 }
    );
  }
}
