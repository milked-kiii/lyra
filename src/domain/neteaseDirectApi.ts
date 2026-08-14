import { createCipheriv, createHash } from 'node:crypto';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/2.10.2.200154';
const AES_KEY = 'e82ckenh8dichen8';
const MUSIC_URL_ENDPOINT = 'https://interface3.music.163.com/eapi/song/enhance/player/url/v1';
const SONG_DETAIL_ENDPOINT = 'https://interface3.music.163.com/eapi/v3/song/detail';
const LYRIC_ENDPOINT = 'https://interface3.music.163.com/eapi/song/lyric/v1';
const SEARCH_ENDPOINT = 'https://interface3.music.163.com/eapi/cloudsearch/pc';
const LEVEL_PRIORITY = ['jymaster', 'hires', 'lossless', 'exhigh', 'standard', 'sky', 'jyeffect'];

type FetchLike = typeof fetch;

interface RequestCookies {
  os: string;
  appver: string;
  osver: string;
  deviceId: string;
}

interface RawSongDetailResponse {
  songs?: Array<{
    id?: number;
    name?: string;
    ar?: Array<{ name?: string }>;
    al?: { name?: string; picUrl?: string };
  }>;
}

interface RawLyricResponse {
  lrc?: { lyric?: string };
  tlyric?: { lyric?: string };
}

interface RawMusicUrlResponse {
  data?: Array<{
    id?: number;
    url?: string | null;
    size?: number;
    level?: string;
  }>;
}

export interface NeteaseResolvedTrackPayload {
  status: number;
  songId: string;
  name: string;
  ar_name: string;
  al_name: string;
  pic: string;
  url: string;
  size: string;
  level: string;
  lyric: string;
  tlyric: string;
}

export interface NeteaseDirectApiOptions {
  fetcher?: FetchLike;
}

export async function resolveNeteaseTrackById(
  songId: string,
  level = 'standard',
  options: NeteaseDirectApiOptions = {}
): Promise<NeteaseResolvedTrackPayload | null> {
  const fetcher = options.fetcher ?? fetch;
  const normalizedSongId = songId.trim();
  if (!normalizedSongId) {
    return null;
  }

  const songDetail = await postEapi<RawSongDetailResponse>(
    SONG_DETAIL_ENDPOINT,
    {
      c: JSON.stringify([{ id: Number(normalizedSongId), v: 0 }]),
      header: JSON.stringify(createHeaderConfig())
    },
    fetcher
  );

  const song = songDetail.songs?.[0];
  if (!song?.name) {
    return null;
  }

  const lyricResult = await postEapi<RawLyricResponse>(
    LYRIC_ENDPOINT,
    {
      id: normalizedSongId,
      cp: false,
      tv: 0,
      lv: 0,
      rv: 0,
      kv: 0,
      yv: 0,
      ytv: 0,
      yrv: 0
    },
    fetcher
  ).catch(() => ({} as RawLyricResponse));

  const urlResult = await resolvePlayableMusicUrl(normalizedSongId, level, fetcher);
  if (!urlResult?.url) {
    return null;
  }

  const artists = song.ar?.map((artist) => artist.name?.trim()).filter(Boolean) ?? [];

  return {
    status: 200,
    songId: normalizedSongId,
    name: song.name,
    ar_name: artists.join('/') || 'Unknown artist',
    al_name: song.al?.name ?? '',
    pic: song.al?.picUrl ?? '',
    url: normalizeHttpUrl(urlResult.url),
    size: formatSize(urlResult.size ?? 0),
    level: formatLevel(urlResult.level ?? level),
    lyric: lyricResult.lrc?.lyric ?? '',
    tlyric: lyricResult.tlyric?.lyric ?? ''
  };
}


export interface NeteaseSearchResult {
  songId: string;
  name: string;
  artist: string;
}

export async function searchNeteaseSong(
  keyword: string,
  options: NeteaseDirectApiOptions = {}
): Promise<NeteaseSearchResult | null> {
  const fetcher = options.fetcher ?? fetch;
  const trimmed = keyword.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const response = await postEapi<{ result?: { songs?: Array<{ id?: number; name?: string; ar?: Array<{ name?: string }> }> } }>(
      SEARCH_ENDPOINT,
      {
        s: trimmed,
        type: 1,
        offset: 0,
        limit: 5,
        total: true
      },
      fetcher
    );

    const songs = response.result?.songs;
    if (!songs || songs.length === 0) {
      return null;
    }

    // Pick the best match by comparing artist + title overlap
    const best = pickBestMatch(songs, trimmed);
    if (!best) {
      return null;
    }

    const artists = best.ar?.map(a => a.name?.trim()).filter(Boolean) ?? [];
    return {
      songId: String(best.id),
      name: best.name ?? '',
      artist: artists.join(' / ') || 'Unknown'
    };
  } catch {
    return null;
  }
}

function pickBestMatch(
  songs: Array<{ id?: number; name?: string; ar?: Array<{ name?: string }> }>,
  keyword: string
): { id?: number; name?: string; ar?: Array<{ name?: string }> } | null {
  const lowerKeyword = keyword.toLowerCase();
  const scored = songs
    .filter(s => s.id)
    .map(song => {
      const title = (song.name ?? '').toLowerCase();
      const artists = (song.ar ?? []).map(a => (a.name ?? '').toLowerCase()).join(' ');
      let score = 0;
      if (lowerKeyword.includes(title) || title.includes(lowerKeyword.split(' ')[0])) {
        score += 10;
      }
      const keywordParts = lowerKeyword.split(/s+/);
      for (const part of keywordParts) {
        if (part && artists.includes(part)) {
          score += 5;
        }
      }
      return { song, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.song ?? null;
}

export function extractNeteaseSongId(value: string): string | null {
  const patterns = [
    /[?&]id=(\d+)/,
    /song\?id=(\d+)/,
    /song\/(\d+)/,
    /(\d{5,})/
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

async function resolvePlayableMusicUrl(
  songId: string,
  requestedLevel: string,
  fetcher: FetchLike
) {
  let currentIndex = LEVEL_PRIORITY.indexOf(requestedLevel);
  if (currentIndex === -1) {
    currentIndex = LEVEL_PRIORITY.indexOf('standard');
  }

  while (currentIndex < LEVEL_PRIORITY.length) {
    const tryLevel = LEVEL_PRIORITY[currentIndex];
    const response = await postEapi<RawMusicUrlResponse>(
      MUSIC_URL_ENDPOINT,
      {
        ids: [Number(songId)],
        level: tryLevel,
        encodeType: 'flac',
        header: JSON.stringify(createHeaderConfig())
      },
      fetcher
    );

    const firstPlayable = response.data?.find((entry) => typeof entry.url === 'string' && entry.url);
    if (firstPlayable?.url) {
      return firstPlayable;
    }

    currentIndex += 1;
  }

  return null;
}

async function postEapi<TResponse>(
  url: string,
  payload: Record<string, unknown>,
  fetcher: FetchLike
): Promise<TResponse> {
  const apiPath = normalizeApiPath(url);
  const digest = hashHexDigest(`nobody${apiPath}use${JSON.stringify(payload)}md5forencrypt`);
  const encryptedBody = `${apiPath}-36cd479b6b5-${JSON.stringify(payload)}-36cd479b6b5-${digest}`;
  const params = hexDigest(aesEncrypt(encryptedBody));
  const body = new URLSearchParams({ params });
  const cookies = buildCookies(createBaseCookies());

  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      'User-Agent': DEFAULT_USER_AGENT,
      Referer: 'https://music.163.com/',
      Cookie: cookies
    },
    body
  });

  if (!response.ok) {
    throw new Error(`NetEase direct API request failed: ${response.status}`);
  }

  return (await response.json()) as TResponse;
}

function normalizeApiPath(url: string): string {
  return new URL(url).pathname.replace('/eapi/', '/api/');
}

function createHeaderConfig() {
  return {
    os: 'pc',
    appver: '',
    osver: '',
    deviceId: 'pyncm!',
    requestId: String(Math.floor(Math.random() * 10000000) + 20000000)
  };
}

function createBaseCookies(): RequestCookies {
  return {
    os: 'pc',
    appver: '',
    osver: '',
    deviceId: 'pyncm!'
  };
}

function buildCookies(cookies: RequestCookies): string {
  return Object.entries(cookies)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

function hashHexDigest(text: string): string {
  return createHash('md5').update(text).digest('hex');
}

function aesEncrypt(text: string, key = AES_KEY): Buffer {
  const cipher = createCipheriv('aes-128-ecb', Buffer.from(key), null);
  cipher.setAutoPadding(false);
  const padded = pkcs7Pad(Buffer.from(text), 16);

  return Buffer.concat([cipher.update(padded), cipher.final()]);
}

function pkcs7Pad(buffer: Buffer, blockSize: number): Buffer {
  const pad = blockSize - (buffer.length % blockSize);
  return Buffer.concat([buffer, Buffer.alloc(pad, pad)]);
}

function hexDigest(buffer: Buffer): string {
  return buffer.toString('hex');
}

function normalizeHttpUrl(url: string): string {
  return url.replace(/^http:\/\//i, 'https://');
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}GB`;
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
  }

  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)}KB`;
  }

  return `${bytes}B`;
}

function formatLevel(level: string): string {
  const labels: Record<string, string> = {
    standard: '标准音质',
    exhigh: '极高音质',
    lossless: '无损音质',
    hires: 'Hires音质',
    jyeffect: '高清环绕声',
    sky: '沉浸环绕声',
    jymaster: '超清母带'
  };

  return labels[level] ?? level;
}
