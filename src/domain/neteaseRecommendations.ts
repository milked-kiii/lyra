import type { Language, Track } from './types';

const NETEASE_DAILY_SOURCE = 'netease-daily';
const DEFAULT_STYLES_BY_LANGUAGE: Record<Language, string[]> = {
  en: ['pop', 'rnb'],
  zh: ['mandopop', 'pop'],
  ja: ['j-pop', 'pop'],
  ko: ['k-pop', 'pop'],
  fr: ['pop', 'french-pop'],
  es: ['latin-pop', 'pop']
};

const DEFAULT_MOODS_BY_LANGUAGE: Record<Language, string[]> = {
  en: ['fresh', 'night', 'soft'],
  zh: ['warm', 'city', 'soft'],
  ja: ['bright', 'soft', 'night'],
  ko: ['bright', 'motion', 'fresh'],
  fr: ['soft', 'city', 'warm'],
  es: ['warm', 'motion', 'fresh']
};

interface NeteaseDailyPayload {
  data?: unknown;
}

interface NeteaseDailySong {
  originalId?: unknown;
  id?: unknown;
  name?: unknown;
  artists?: unknown;
  duration?: unknown;
  jumpUrl?: unknown;
  playFlag?: unknown;
  visible?: unknown;
}

export function mapNeteaseDailyTracks(response: unknown): Track[] {
  const payload = response as NeteaseDailyPayload | null;
  const songs = Array.isArray(payload?.data) ? (payload.data as NeteaseDailySong[]) : [];

  return songs
    .map(mapDailySongToTrack)
    .filter((track): track is Track => track !== null);
}

function mapDailySongToTrack(song: NeteaseDailySong): Track | null {
  const title = toNonEmptyString(song.name);
  if (!title) {
    return null;
  }

  const originalId = normalizeId(song.originalId ?? song.id);
  if (!originalId) {
    return null;
  }

  const artist = extractArtistName(song.artists);
  const language = detectLanguage(`${title} ${artist}`);
  const energy = estimateEnergy(title, artist, song.duration);
  const familiarity = estimateFamiliarity(title, artist);

  return {
    id: `netease-daily-${originalId}`,
    title,
    artist,
    language,
    styles: DEFAULT_STYLES_BY_LANGUAGE[language],
    moods: DEFAULT_MOODS_BY_LANGUAGE[language],
    energy,
    familiarity,
    source: NETEASE_DAILY_SOURCE,
    streamUrl: '',
    externalUrl: buildExternalUrl(originalId, song.jumpUrl),
    playable: toBoolean(song.playFlag) || toBoolean(song.visible)
  };
}

function extractArtistName(value: unknown): string {
  if (!Array.isArray(value)) {
    return 'Unknown artist';
  }

  const names = value
    .map((artist) => {
      if (!artist || typeof artist !== 'object') {
        return null;
      }

      const candidate = (artist as { name?: unknown }).name;
      return toNonEmptyString(candidate);
    })
    .filter((name): name is string => Boolean(name));

  return names.length > 0 ? names.join(' / ') : 'Unknown artist';
}

function normalizeId(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return toNonEmptyString(value);
}

function buildExternalUrl(originalId: string, jumpUrl: unknown): string {
  const resolvedJumpUrl = toNonEmptyString(jumpUrl);
  if (resolvedJumpUrl?.startsWith('http://') || resolvedJumpUrl?.startsWith('https://')) {
    return resolvedJumpUrl;
  }

  return `https://music.163.com/#/song?id=${encodeURIComponent(originalId)}`;
}

function detectLanguage(text: string): Language {
  if (/[\u4e00-\u9fff]/.test(text)) {
    return 'zh';
  }

  if (/[\u3040-\u30ff]/.test(text)) {
    return 'ja';
  }

  if (/[\uac00-\ud7af]/.test(text)) {
    return 'ko';
  }

  return 'en';
}

function estimateEnergy(title: string, artist: string, duration: unknown): number {
  const text = `${title} ${artist}`.toLowerCase();
  const durationMs = typeof duration === 'number' && Number.isFinite(duration) ? duration : 210000;
  let score = durationMs < 180000 ? 64 : durationMs > 300000 ? 46 : 55;

  if (/(night|moon|slow|quiet|dream|晚|夜|月|雨)/.test(text)) {
    score -= 10;
  }

  if (/(dance|run|power|sun|light|fire|love|夏|风|光)/.test(text)) {
    score += 10;
  }

  return clamp(score, 28, 84);
}

function estimateFamiliarity(title: string, artist: string): number {
  const text = `${title} ${artist}`.toLowerCase();
  let score = /周杰伦|林俊杰|五月天|adele|taylor swift|the weeknd|sza/.test(text) ? 82 : 64;

  if (/live|demo|mix|remaster|version|伴奏/.test(text)) {
    score -= 8;
  }

  return clamp(score, 45, 90);
}

function toNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function toBoolean(value: unknown): boolean {
  return value === true;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
