import familiarPool from './familiarPool.json';
import type { Track } from './types';

type FamiliarPoolTrack = Track & {
  rank: number;
  qishuiTrackId: string;
  album: string;
  genre: string;
  durationMs: number;
};

type FamiliarPoolData = {
  playlist: {
    id: string;
    title: string;
    owner: string;
    sourceUrl: string;
    importedAt: string;
  };
  summary: {
    trackCount: number;
    languageBreakdown: Record<string, number>;
    topArtists: Array<{ name: string; count: number }>;
    topStyles: Array<{ name: string; count: number }>;
  };
  tracks: FamiliarPoolTrack[];
};

const familiarPoolData = familiarPool as FamiliarPoolData;

export const FAMILIAR_POOL = familiarPoolData;
export const FAMILIAR_POOL_TRACKS: Track[] = familiarPoolData.tracks;
