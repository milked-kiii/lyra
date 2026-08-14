import { FAMILIAR_POOL_TRACKS } from './familiarPool';
import { TRACKS } from './tracks';
import type { Track } from './types';

export const BASE_TRACK_POOL = mergeTrackPools(FAMILIAR_POOL_TRACKS, TRACKS);

export function mergeTrackPools(...pools: Track[][]): Track[] {
  const merged: Track[] = [];
  const seen = new Set<string>();

  for (const pool of pools) {
    for (const track of pool) {
      const key = buildTrackKey(track);
      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(track);
    }
  }

  return merged;
}

function buildTrackKey(track: Pick<Track, 'title' | 'artist'>): string {
  return `${normalize(track.title)}::${normalize(track.artist)}`;
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}
