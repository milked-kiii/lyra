import { describe, expect, it } from 'vitest';
import {
  createRadioSnapshot,
  restoreRadioSnapshot,
  type RadioSnapshot
} from './sessionStorage';
import { createProfile, createSession, recommendNextTrack } from './recommender';
import { TRACKS } from './tracks';

describe('radio session storage', () => {
  it('creates a serializable snapshot from active radio state', () => {
    const profile = createProfile({
      mood: 'late-night gloss',
      context: 'coding',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const recommendation = recommendNextTrack(profile, session, TRACKS);

    const snapshot = createRadioSnapshot(profile, session, recommendation);

    expect(snapshot.version).toBe(1);
    expect(snapshot.profile).toEqual(profile);
    expect(snapshot.session).toEqual(session);
    expect(snapshot.recommendation.trackId).toBe(recommendation.track.id);
  });

  it('restores a snapshot when the track still exists', () => {
    const profile = createProfile({
      mood: 'clean focus',
      context: 'working',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const recommendation = recommendNextTrack(profile, session, TRACKS);
    const snapshot = createRadioSnapshot(profile, session, recommendation);

    const restored = restoreRadioSnapshot(snapshot, TRACKS);

    expect(restored?.profile).toEqual(profile);
    expect(restored?.session).toEqual(session);
    expect(restored?.recommendation.track.id).toBe(recommendation.track.id);
  });

  it('returns null for incompatible or orphaned snapshots', () => {
    const orphaned: RadioSnapshot = {
      version: 1,
      profile: createProfile({
        mood: 'soft',
        context: 'walking',
        novelty: 'balanced'
      }),
      session: createSession(
        createProfile({
          mood: 'soft',
          context: 'walking',
          novelty: 'balanced'
        })
      ),
      recommendation: {
        trackId: 'missing-track'
      }
    };

    expect(restoreRadioSnapshot(orphaned, TRACKS)).toBeNull();
    expect(restoreRadioSnapshot({ ...orphaned, version: 99 }, TRACKS)).toBeNull();
  });

  it('hydrates legacy snapshots that do not have a taste profile', () => {
    const profile = createProfile({
      mood: 'soft',
      context: 'walking',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const recommendation = recommendNextTrack(profile, session, TRACKS);
    const snapshot = createRadioSnapshot(profile, session, recommendation);
    const legacySnapshot = {
      ...snapshot,
      session: {
        explorationLevel: snapshot.session.explorationLevel,
        skipStreak: snapshot.session.skipStreak,
        routeConfidence: snapshot.session.routeConfidence,
        directionShift: snapshot.session.directionShift,
        history: snapshot.session.history
      }
    } as RadioSnapshot;

    const restored = restoreRadioSnapshot(legacySnapshot, TRACKS);

    expect(restored?.session.tasteProfile).toEqual({
      likedStyles: {},
      rejectedStyles: {},
      languageAffinity: {},
      energyTarget: 50
    });
  });
});
