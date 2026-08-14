import { describe, expect, it } from 'vitest';
import {
  applyFeedback,
  createProfile,
  createSession,
  recommendNextTrack
} from './recommender';
import { TRACKS } from './tracks';
import type { Track } from './types';

describe('radio recommender', () => {
  it('keeps the catalog well-stocked in primary languages', () => {
    const englishCount = TRACKS.filter((track) => track.language === 'en').length;
    const chineseCount = TRACKS.filter((track) => track.language === 'zh').length;

    expect(englishCount).toBeGreaterThanOrEqual(50);
    expect(chineseCount).toBeGreaterThanOrEqual(50);
  });

  it('creates a profile from onboarding answers and excludes rock', () => {
    const profile = createProfile({
      mood: 'late-night, glossy, a little strange',
      context: 'coding after dinner',
      novelty: 'balanced'
    });

    expect(profile.excludedStyles).toContain('rock');
    expect(profile.languagePriority).toEqual(['en', 'zh']);
    expect(profile.explorationTarget).toBe(0.4);
  });

  it('recommends a playable non-rock first track', () => {
    const profile = createProfile({
      mood: 'soft but fresh',
      context: 'walking',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const recommendation = recommendNextTrack(profile, session, TRACKS);

    expect(recommendation.track.playable).toBe(true);
    expect(recommendation.track.styles).not.toContain('rock');
    expect(recommendation.script.en.length).toBeGreaterThan(10);
    expect(recommendation.script.zh.length).toBeGreaterThan(4);
  });

  it('raises exploration after too familiar feedback', () => {
    const profile = createProfile({
      mood: 'warm city pop',
      context: 'evening train',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const first = recommendNextTrack(profile, session, TRACKS);
    const updated = applyFeedback(session, first.track, 'too_familiar');

    expect(updated.explorationLevel).toBeGreaterThan(session.explorationLevel);
    expect(updated.skipStreak).toBe(0);
  });

  it('treats repeated next feedback as a sign to change route', () => {
    const profile = createProfile({
      mood: 'clean electronic',
      context: 'working',
      novelty: 'balanced'
    });
    let session = createSession(profile);
    const first = recommendNextTrack(profile, session, TRACKS);

    session = applyFeedback(session, first.track, 'next');
    session = applyFeedback(session, first.track, 'next');
    session = applyFeedback(session, first.track, 'next');

    expect(session.skipStreak).toBe(3);
    expect(session.routeConfidence).toBeLessThan(0.5);
    expect(session.directionShift).toBe(true);
  });

  it('does not repeat the current track on the next recommendation', () => {
    const profile = createProfile({
      mood: 'dreamy rnb',
      context: 'midnight browsing',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const first = recommendNextTrack(profile, session, TRACKS);
    const updated = applyFeedback(session, first.track, 'more_novel');
    const second = recommendNextTrack(profile, updated, TRACKS);

    expect(second.track.id).not.toBe(first.track.id);
  });

  it('nudges the next recommendation toward chinese after an english streak', () => {
    const profile = createProfile({
      mood: 'late-night gloss',
      context: 'coding',
      novelty: 'balanced'
    });
    const session = createSession(profile);

    session.history.push(
      { trackId: 'en-001', language: 'en', feedback: 'like_direction' },
      { trackId: 'en-002', language: 'en', feedback: 'like_direction' }
    );

    const recommendation = recommendNextTrack(profile, session, TRACKS);

    expect(recommendation.track.language).toBe('zh');
  });

  it('builds a taste profile from liked and rejected tracks', () => {
    const profile = createProfile({
      mood: 'late-night gloss',
      context: 'coding',
      novelty: 'balanced'
    });
    let session = createSession(profile);
    const liked = makeTrack({
      id: 'liked-rnb',
      language: 'en',
      styles: ['rnb', 'soul'],
      energy: 42,
      familiarity: 60
    });
    const rejected = makeTrack({
      id: 'rejected-dance',
      language: 'zh',
      styles: ['dance-pop', 'electronic'],
      energy: 88,
      familiarity: 72
    });

    session = applyFeedback(session, liked, 'like_direction');
    session = applyFeedback(session, rejected, 'not_the_vibe');

    expect(session.tasteProfile.likedStyles.rnb).toBeGreaterThan(0);
    expect(session.tasteProfile.likedStyles.soul).toBeGreaterThan(0);
    expect(session.tasteProfile.rejectedStyles['dance-pop']).toBeGreaterThan(0);
    expect(session.tasteProfile.energyTarget).toBeLessThan(60);
  });

  it('prefers tracks aligned with liked styles over generic high scoring tracks', () => {
    const profile = createProfile({
      mood: 'late-night gloss',
      context: 'coding',
      novelty: 'balanced'
    });
    let session = createSession(profile);
    session = applyFeedback(
      session,
      makeTrack({
        id: 'liked-soul',
        styles: ['soul'],
        energy: 42,
        familiarity: 62
      }),
      'like_direction'
    );

    const recommendation = recommendNextTrack(profile, session, [
      makeTrack({
        id: 'soul-match',
        styles: ['soul', 'rnb'],
        energy: 44,
        familiarity: 60
      }),
      makeTrack({
        id: 'generic-pop',
        styles: ['dance-pop'],
        energy: 82,
        familiarity: 40
      })
    ]);

    expect(recommendation.track.id).toBe('soul-match');
    expect(recommendation.reasonTags).toContain('taste-match');
  });

  it('avoids recently played tracks when there are enough alternatives', () => {
    const profile = createProfile({
      mood: 'late-night gloss',
      context: 'coding',
      novelty: 'balanced'
    });
    const session = createSession(profile);
    const tracks = Array.from({ length: 8 }, (_, index) =>
      makeTrack({
        id: `track-${index}`,
        language: index % 2 === 0 ? 'en' : 'zh',
        styles: ['rnb'],
        energy: 50,
        familiarity: 60 - index
      })
    );

    for (const track of tracks.slice(0, 5)) {
      session.history.push({ trackId: track.id, language: track.language, feedback: 'next' });
    }

    const recommendation = recommendNextTrack(profile, session, tracks);

    expect(tracks.slice(0, 5).map((track) => track.id)).not.toContain(recommendation.track.id);
  });
});

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: 'track',
    title: 'Track',
    artist: 'Artist',
    language: 'en',
    styles: ['pop'],
    moods: ['late-night'],
    energy: 50,
    familiarity: 50,
    source: 'test',
    streamUrl: '',
    externalUrl: '',
    playable: true,
    ...overrides
  };
}
