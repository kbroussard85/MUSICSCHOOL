/**
 * YouTube Utility Helper for NXT STAGE MUSIC Practice Engine.
 * Extracts video IDs from various URL formats and produces embeddable links and thumbnails.
 */

/**
 * Reliably extracts an 11-character YouTube video ID from:
 * - Raw video IDs (e.g. "dQw4w9WgXcQ")
 * - Standard watch URLs (e.g. "https://www.youtube.com/watch?v=dQw4w9WgXcQ")
 * - Short links (e.g. "https://youtu.be/dQw4w9WgXcQ")
 * - Embed links (e.g. "https://www.youtube.com/embed/dQw4w9WgXcQ")
 * - Shorts (e.g. "https://www.youtube.com/shorts/dQw4w9WgXcQ")
 * - Mobile / Music URLs (e.g. "https://music.youtube.com/watch?v=dQw4w9WgXcQ")
 * - URLs with query strings, timestamps, or playlists
 */
export function extractYouTubeId(input: string): string | null {
  if (!input || typeof input !== 'string') return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Exact 11-character alphanumeric, underscore, or hyphen ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // 2. Comprehensive regex covering standard, short, embed, and shorts formats
  const patterns = [
    // youtu.be/<id>
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
    // youtube.com/embed/<id>
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/i,
    // youtube.com/shorts/<id>
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/i,
    // youtube.com/v/<id>
    /(?:youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/i,
    // youtube.com/watch?v=<id> or ?feature=...&v=<id>
    /[?&]v=([a-zA-Z0-9_-]{11})/i,
    // Fallback: any standard youtube.com URL followed by 11 chars
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/))([a-zA-Z0-9_-]{11})/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Validates whether a given string is a valid 11-char YouTube ID.
 */
export function isValidYouTubeId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

/**
 * Generates an optimized, privacy-enhanced YouTube embed URL.
 */
export function getYouTubeEmbedUrl(
  videoId: string,
  options: {
    autoplay?: boolean;
    loop?: boolean;
    start?: number;
    controls?: boolean;
  } = {}
): string {
  const { autoplay = false, loop = false, start, controls = true } = options;
  const params = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    controls: controls ? '1' : '0',
    autoplay: autoplay ? '1' : '0',
  });

  if (start && start > 0) {
    params.set('start', Math.floor(start).toString());
  }

  if (loop) {
    params.set('loop', '1');
    params.set('playlist', videoId);
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

/**
 * Returns the URL of the YouTube video's thumbnail image.
 */
export function getYouTubeThumbnail(
  videoId: string,
  quality: 'maxresdefault' | 'hqdefault' | 'mqdefault' | 'default' = 'hqdefault'
): string {
  return `https://img.youtube.com/vi/${videoId}/${quality}.jpg`;
}
