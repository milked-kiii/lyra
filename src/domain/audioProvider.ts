import type { Track } from './types';

export interface PlaybackInfo {
  source: string;
  streamUrl: string;
  externalUrl: string;
}

export interface PlaybackResolverOptions {
  fetcher?: typeof fetch;
  jamendoClientId?: string;
}

export function resolvePlayback(track: Track): PlaybackInfo | null {
  if (!track.playable || track.streamUrl.trim() === '') {
    return null;
  }

  return {
    source: track.source,
    streamUrl: track.streamUrl,
    externalUrl: track.externalUrl
  };
}

const PER_SOURCE_TIMEOUT_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms);
    })
  ]).catch(() => null);
}

export async function resolveOnlinePlayback(
  track: Track,
  options: PlaybackResolverOptions | typeof fetch = fetch
): Promise<PlaybackInfo | null> {
  const normalizedOptions =
    typeof options === 'function'
      ? {
          fetcher: options
        }
      : options;
  const fetcher = normalizedOptions.fetcher ?? fetch;

  const directPlayback = resolvePlayback(track);
  if (directPlayback) {
    return directPlayback;
  }

  if (!track.playable) {
    return null;
  }

  const neteasePlayback = await withTimeout(resolveNeteasePlayback(track, fetcher), PER_SOURCE_TIMEOUT_MS);
  if (neteasePlayback) {
    return neteasePlayback;
  }

  const audiusPlayback = await withTimeout(resolveAudiusPlayback(track, fetcher), PER_SOURCE_TIMEOUT_MS);
  if (audiusPlayback) {
    return audiusPlayback;
  }

  const jamendoPlayback = await withTimeout(
    resolveJamendoPlayback(track, normalizedOptions.jamendoClientId, fetcher),
    PER_SOURCE_TIMEOUT_MS
  );
  if (jamendoPlayback) {
    return jamendoPlayback;
  }

  if (track.source !== 'itunes-preview-search' && track.source !== 'online-search') {
    return null;
  }

  return withTimeout(resolveItunesPreview(track, fetcher), PER_SOURCE_TIMEOUT_MS);
}

async function resolveNeteasePlayback(
  track: Track,
  fetcher: typeof fetch
): Promise<PlaybackInfo | null> {
  const response = await fetcher('/api/netease/resolve', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      url: track.externalUrl,
      keyword: `${track.title} ${track.artist}`.trim()
    })
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as NeteaseResolvedResponse;
  if (!payload.url) {
    return null;
  }

  return {
    source: 'netease-direct',
    streamUrl: payload.url,
    externalUrl: buildNeteaseExternalUrl(payload.songId, track.externalUrl)
  };
}

async function resolveAudiusPlayback(
  track: Track,
  fetcher: typeof fetch
): Promise<PlaybackInfo | null> {
  const hostResponse = await fetcher('https://api.audius.co');
  if (!hostResponse.ok) {
    return null;
  }

  const hostPayload = (await hostResponse.json()) as {
    data?: string[];
  };
  const discoveryHost = hostPayload.data?.[0];
  if (!discoveryHost) {
    return null;
  }

  const params = new URLSearchParams({
    query: `${track.title} ${track.artist}`,
    app_name: 'lyra_personal_radio',
    limit: '5'
  });
  const searchResponse = await fetcher(`${discoveryHost}/v1/tracks/search?${params.toString()}`);
  if (!searchResponse.ok) {
    return null;
  }

  const searchPayload = (await searchResponse.json()) as {
    data?: Array<{
      id?: string;
      title?: string;
      user?: {
        name?: string;
        handle?: string;
      };
    }>;
  };
  const firstTrack = searchPayload.data?.find((candidate) => Boolean(candidate.id));
  if (!firstTrack?.id) {
    return null;
  }

  const streamUrl = `${discoveryHost}/v1/tracks/${firstTrack.id}/stream?app_name=lyra_personal_radio`;

  return {
    source: 'audius-search',
    streamUrl,
    externalUrl: buildAudiusExternalUrl(firstTrack)
  };
}

async function resolveJamendoPlayback(
  track: Track,
  clientId: string | undefined,
  fetcher: typeof fetch
): Promise<PlaybackInfo | null> {
  if (!clientId) {
    return null;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: '1',
    audioformat: 'mp32',
    namesearch: track.title,
    artist_name: track.artist
  });
  const response = await fetcher(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`);
  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    headers?: {
      status?: string;
    };
    results?: Array<{
      audio?: string;
      shareurl?: string;
    }>;
  };
  if (payload.headers?.status !== 'success') {
    return null;
  }

  const firstResult = payload.results?.find((result) => result.audio);
  if (!firstResult?.audio) {
    return null;
  }

  return {
    source: 'jamendo-search',
    streamUrl: firstResult.audio,
    externalUrl: firstResult.shareurl ?? track.externalUrl
  };
}

async function resolveItunesPreview(
  track: Track,
  fetcher: typeof fetch
): Promise<PlaybackInfo | null> {
  const params = new URLSearchParams({
    term: `${track.title} ${track.artist}`,
    media: 'music',
    entity: 'song',
    limit: '1'
  });

  const response = await fetcher(`https://itunes.apple.com/search?${params.toString()}`);
  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    results?: Array<{
      previewUrl?: string;
      trackViewUrl?: string;
    }>;
  };
  const firstResult = payload.results?.find((result) => result.previewUrl);

  if (!firstResult?.previewUrl) {
    return null;
  }

  return {
    source: track.source,
    streamUrl: firstResult.previewUrl,
    externalUrl: firstResult.trackViewUrl ?? track.externalUrl
  };
}

function buildAudiusExternalUrl(track: {
  title?: string;
  user?: {
    name?: string;
    handle?: string;
  };
}): string {
  const creator =
    sanitizeAudiusSlug(track.user?.handle) ?? sanitizeAudiusSlug(track.user?.name) ?? 'track';
  const title = sanitizeAudiusSlug(track.title) ?? 'track';
  return `https://audius.co/${creator}/${title}`;
}

function sanitizeAudiusSlug(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9\-_]/g, '');

  return normalized.length > 0 ? normalized : null;
}

interface NeteaseResolvedResponse {
  url?: string;
  songId?: unknown;
}

function buildNeteaseExternalUrl(songId: unknown, fallbackExternalUrl: string): string {
  if (typeof songId === 'number' && Number.isFinite(songId)) {
    return `https://music.163.com/#/song?id=${songId}`;
  }

  if (typeof songId === 'string' && songId.trim() !== '') {
    return `https://music.163.com/#/song?id=${songId.trim()}`;
  }

  return fallbackExternalUrl;
}
