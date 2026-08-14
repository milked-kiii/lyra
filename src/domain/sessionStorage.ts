import { createHostScript } from './scripts';
import type {
  Language,
  RadioSession,
  Recommendation,
  TasteProfile,
  Track,
  UserProfile
} from './types';

export const RADIO_STORAGE_KEY = 'lyra.radio.snapshot';
const SNAPSHOT_VERSION = 1;

export interface RadioSnapshot {
  version: number;
  profile: UserProfile;
  session: RadioSession;
  recommendation: {
    trackId: string;
  };
}

export interface RestoredRadioState {
  profile: UserProfile;
  session: RadioSession;
  recommendation: Recommendation;
}

export function createRadioSnapshot(
  profile: UserProfile,
  session: RadioSession,
  recommendation: Recommendation
): RadioSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    profile,
    session,
    recommendation: {
      trackId: recommendation.track.id
    }
  };
}

export function restoreRadioSnapshot(
  snapshot: RadioSnapshot,
  tracks: Track[]
): RestoredRadioState | null {
  if (snapshot.version !== SNAPSHOT_VERSION) {
    return null;
  }

  const track = tracks.find((candidate) => candidate.id === snapshot.recommendation.trackId);
  if (!track) {
    return null;
  }

  const feedback = snapshot.session.history.at(-1)?.feedback;

  return {
    profile: snapshot.profile,
    session: hydrateSessionLanguages(snapshot.session, tracks),
    recommendation: {
      track,
      script: createHostScript(track, feedback),
      reasonTags: [
        snapshot.session.explorationLevel > 0.5 ? 'fresh-push' : 'steady-fit',
        snapshot.session.directionShift ? 'route-shift' : 'current-lane',
        track.language
      ]
    }
  };
}

function hydrateSessionLanguages(session: RadioSession, tracks: Track[]): RadioSession {
  return {
    ...session,
    tasteProfile: hydrateTasteProfile(session.tasteProfile),
    history: session.history.map((entry) => ({
      ...entry,
      language: entry.language ?? findTrackLanguage(entry.trackId, tracks)
    }))
  };
}

function hydrateTasteProfile(tasteProfile: TasteProfile | undefined): TasteProfile {
  return {
    likedStyles: tasteProfile?.likedStyles ?? {},
    rejectedStyles: tasteProfile?.rejectedStyles ?? {},
    languageAffinity: tasteProfile?.languageAffinity ?? {},
    energyTarget: tasteProfile?.energyTarget ?? 50
  };
}

function findTrackLanguage(trackId: string, tracks: Track[]): Language {
  return tracks.find((track) => track.id === trackId)?.language ?? 'en';
}

export function readRadioSnapshot(storage: Storage): RadioSnapshot | null {
  const raw = storage.getItem(RADIO_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as RadioSnapshot;
  } catch {
    return null;
  }
}

export function writeRadioSnapshot(storage: Storage, snapshot: RadioSnapshot): void {
  storage.setItem(RADIO_STORAGE_KEY, JSON.stringify(snapshot));
}

export function clearRadioSnapshot(storage: Storage): void {
  storage.removeItem(RADIO_STORAGE_KEY);
}
