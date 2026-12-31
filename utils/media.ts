import type { Language } from '@/types/database';

export type MediaSource =
  | {
      kind: 'youtube';
      url: string;
      videoId: string;
      embedUrl: string;
      label: string;
    }
  | {
      kind: 'audio';
      url: string;
      label: string;
    }
  | {
      kind: 'external';
      url: string;
      label: string;
    };

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const DIRECT_AUDIO_EXT_PATTERN = /\.(mp3|m4a|wav|ogg|opus|aac|flac)$/i;

/**
 * Validates and normalizes a user-provided audio/video URL.
 * Returns null for empty input; throws an Error for invalid or non-http(s) URLs.
 */
export function parseOptionalMediaUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Audio/video link must be a valid URL starting with https:// or http://.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Audio/video link must start with https:// or http://.');
  }

  return parsed.toString();
}

/**
 * Safely returns a normalized http(s) URL or null without throwing.
 */
export function safeMediaUrl(raw: string | null | undefined): string | null {
  try {
    return parseOptionalMediaUrl(raw);
  } catch {
    return null;
  }
}

function parseStartSeconds(rawTime: string | null): number | null {
  if (!rawTime) return null;
  const trimmed = rawTime.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return secs > 0 ? secs : null;
  }

  // Supports formats like 1m30s, 2m, 45s, 1h2m3s
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return null;
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : null;
}

export function extractYouTubeInfo(url: string): { videoId: string; startSeconds: number | null } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let candidateId: string | null = null;

  if (host === 'youtu.be') {
    candidateId = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch') {
      candidateId = parsed.searchParams.get('v');
    } else if (
      segments.length >= 2 &&
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
    ) {
      candidateId = segments[1];
    }
  }

  if (!candidateId || !YOUTUBE_ID_PATTERN.test(candidateId)) {
    return null;
  }

  const startSeconds =
    parseStartSeconds(parsed.searchParams.get('t')) ??
    parseStartSeconds(parsed.searchParams.get('start'));

  return { videoId: candidateId, startSeconds };
}

function getFriendlyHostLabel(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('soundcloud.com')) return 'SoundCloud';
    if (host.includes('spotify.com')) return 'Spotify';
    if (host.includes('drive.google.com')) return 'Google Drive';
    if (host.includes('vimeo.com')) return 'Vimeo';
    if (host.includes('youtube.com') || host === 'youtu.be') return 'YouTube';
    return host;
  } catch {
    return 'Audio link';
  }
}

export function getMediaSource(rawUrl: string | null | undefined): MediaSource | null {
  const normalizedUrl = safeMediaUrl(rawUrl);
  if (!normalizedUrl) {
    return null;
  }

  const youtube = extractYouTubeInfo(normalizedUrl);
  if (youtube) {
    const embedParams = new URLSearchParams({ rel: '0' });
    if (youtube.startSeconds) {
      embedParams.set('start', String(youtube.startSeconds));
    }
    return {
      kind: 'youtube',
      url: normalizedUrl,
      videoId: youtube.videoId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtube.videoId}?${embedParams.toString()}`,
      label: 'YouTube',
    };
  }

  try {
    const parsed = new URL(normalizedUrl);
    if (DIRECT_AUDIO_EXT_PATTERN.test(parsed.pathname)) {
      return {
        kind: 'audio',
        url: normalizedUrl,
        label: 'Audio',
      };
    }
  } catch {
    return null;
  }

  return {
    kind: 'external',
    url: normalizedUrl,
    label: getFriendlyHostLabel(normalizedUrl),
  };
}

export function buildYouTubeSearchUrl(title: string, language?: Language): string {
  const trimmedTitle = title.trim();
  const hasMezmurWord = /mezmur|መዝሙር/i.test(trimmedTitle);
  const suffix = hasMezmurWord
    ? ''
    : language === 'English'
      ? ' Orthodox mezmur'
      : ' መዝሙር';
  const query = `${trimmedTitle}${suffix}`.trim();
  const params = new URLSearchParams({ search_query: query });
  return `https://www.youtube.com/results?${params.toString()}`;
}
