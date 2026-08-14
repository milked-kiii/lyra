import { createHostScript } from './scripts';
import type {
  FeedbackType,
  OnboardingAnswers,
  RadioSession,
  Recommendation,
  TasteProfile,
  Track,
  UserProfile
} from './types';

const RECENT_TRACK_WINDOW = 5;

const noveltyMap = {
  safe: 0.2,
  balanced: 0.4,
  novel: 0.6
} as const;

export function createProfile(answers: OnboardingAnswers): UserProfile {
  return {
    moodText: answers.mood.trim(),
    contextText: answers.context.trim(),
    languagePriority: ['en', 'zh'],
    excludedStyles: ['rock'],
    explorationTarget: noveltyMap[answers.novelty]
  };
}

export function createSession(profile: UserProfile): RadioSession {
  return {
    explorationLevel: profile.explorationTarget,
    skipStreak: 0,
    routeConfidence: 0.72,
    directionShift: false,
    tasteProfile: {
      likedStyles: {},
      rejectedStyles: {},
      languageAffinity: {},
      energyTarget: 50
    },
    history: []
  };
}

export function applyFeedback(
  session: RadioSession,
  track: Track,
  feedback: FeedbackType
): RadioSession {
  const skipStreak = feedback === 'next' ? session.skipStreak + 1 : 0;
  const routeConfidence = clamp(
    session.routeConfidence + confidenceDelta(feedback) - (skipStreak >= 3 ? 0.24 : 0),
    0,
    1
  );

  return {
    explorationLevel: clamp(session.explorationLevel + explorationDelta(feedback), 0.1, 0.85),
    skipStreak,
    routeConfidence,
    directionShift: skipStreak >= 3 || feedback === 'not_the_vibe',
    tasteProfile: updateTasteProfile(session.tasteProfile, track, feedback),
    history: [
      ...session.history,
      {
        trackId: track.id,
        language: track.language,
        feedback
      }
    ]
  };
}

export function recommendNextTrack(
  profile: UserProfile,
  session: RadioSession,
  tracks: Track[]
): Recommendation {
  const playedIds = new Set(getExcludedRecentTrackIds(session, tracks));
  const candidates = tracks.filter((track) => isEligible(track, profile, playedIds));

  if (candidates.length === 0) {
    throw new Error('No playable tracks available for this profile.');
  }

  const feedback = session.history.at(-1)?.feedback;
  const sorted = [...candidates].sort(
    (a, b) => scoreTrack(b, profile, session) - scoreTrack(a, profile, session)
  );
  const track = sorted[0];

  return {
    track,
    script: createHostScript(track, feedback),
    reasonTags: buildReasonTags(track, session)
  };
}

function getExcludedRecentTrackIds(session: RadioSession, tracks: Track[]): string[] {
  const recentIds = session.history.slice(-RECENT_TRACK_WINDOW).map((entry) => entry.trackId);
  const playablePoolSize = tracks.filter(
    (track) => track.playable && !session.history.slice(0, -RECENT_TRACK_WINDOW).some((entry) => entry.trackId === track.id)
  ).length;

  return playablePoolSize > RECENT_TRACK_WINDOW ? recentIds : session.history.map((entry) => entry.trackId);
}

function isEligible(track: Track, profile: UserProfile, playedIds: Set<string>): boolean {
  return (
    track.playable &&
    !playedIds.has(track.id) &&
    !track.styles.some((style) => profile.excludedStyles.includes(style))
  );
}

function scoreTrack(track: Track, profile: UserProfile, session: RadioSession): number {
  const languageScore =
    (profile.languagePriority.includes(track.language) ? 30 : 5) +
    languageBalanceBonus(track, session);
  const noveltyScore = (1 - track.familiarity / 100) * session.explorationLevel * 42;
  const stabilityScore = (track.familiarity / 100) * (1 - session.explorationLevel) * 28;
  const shiftBonus = session.directionShift && track.energy < 58 ? 12 : 0;
  const moodBonus = moodOverlap(track, profile) * 8;
  const tasteScore = scoreTasteFit(track, session.tasteProfile);
  const familiarPoolScore = track.source === 'qishui-familiar' ? 16 : 0;

  return (
    languageScore +
    noveltyScore +
    stabilityScore +
    shiftBonus +
    moodBonus +
    tasteScore +
    familiarPoolScore
  );
}

function updateTasteProfile(
  tasteProfile: TasteProfile,
  track: Track,
  feedback: FeedbackType
): TasteProfile {
  const next: TasteProfile = {
    likedStyles: { ...tasteProfile.likedStyles },
    rejectedStyles: { ...tasteProfile.rejectedStyles },
    languageAffinity: { ...tasteProfile.languageAffinity },
    energyTarget: tasteProfile.energyTarget
  };

  if (feedback === 'like_direction') {
    for (const style of track.styles) {
      next.likedStyles[style] = (next.likedStyles[style] ?? 0) + 1;
    }
    next.languageAffinity[track.language] = (next.languageAffinity[track.language] ?? 0) + 0.5;
    next.energyTarget = weightedAverage(next.energyTarget, track.energy, 0.35);
  }

  if (feedback === 'not_the_vibe') {
    for (const style of track.styles) {
      next.rejectedStyles[style] = (next.rejectedStyles[style] ?? 0) + 1;
    }
    next.languageAffinity[track.language] = (next.languageAffinity[track.language] ?? 0) - 0.35;
    next.energyTarget = weightedAverage(next.energyTarget, 100 - track.energy, 0.2);
  }

  if (feedback === 'too_familiar' || feedback === 'more_novel') {
    for (const style of track.styles) {
      next.rejectedStyles[style] = (next.rejectedStyles[style] ?? 0) + 0.35;
    }
  }

  return next;
}

function scoreTasteFit(track: Track, tasteProfile: TasteProfile): number {
  const likedStyleScore = track.styles.reduce(
    (sum, style) => sum + (tasteProfile.likedStyles[style] ?? 0) * 16,
    0
  );
  const rejectedStylePenalty = track.styles.reduce(
    (sum, style) => sum + (tasteProfile.rejectedStyles[style] ?? 0) * 18,
    0
  );
  const languageAffinityScore = (tasteProfile.languageAffinity[track.language] ?? 0) * 8;
  const energyDistance = Math.abs(track.energy - tasteProfile.energyTarget);
  const energyScore = Math.max(0, 10 - energyDistance / 5);

  return likedStyleScore - rejectedStylePenalty + languageAffinityScore + energyScore;
}

function moodOverlap(track: Track, profile: UserProfile): number {
  const text = `${profile.moodText} ${profile.contextText}`.toLowerCase();
  return track.moods.filter((mood) => text.includes(mood)).length;
}

function languageBalanceBonus(track: Track, session: RadioSession): number {
  const recentLanguages = session.history.slice(-2).map((entry) => entry.language);

  if (recentLanguages.length < 2) {
    return 0;
  }

  if (recentLanguages.every((language) => language === 'en') && track.language === 'zh') {
    return 18;
  }

  if (recentLanguages.every((language) => language === 'zh') && track.language === 'en') {
    return 18;
  }

  return 0;
}

function explorationDelta(feedback: FeedbackType): number {
  switch (feedback) {
    case 'like_direction':
      return -0.04;
    case 'too_familiar':
      return 0.18;
    case 'more_novel':
      return 0.24;
    case 'not_the_vibe':
      return 0.08;
    case 'next':
      return 0.04;
  }
}

function confidenceDelta(feedback: FeedbackType): number {
  switch (feedback) {
    case 'like_direction':
      return 0.12;
    case 'too_familiar':
      return -0.03;
    case 'more_novel':
      return 0.02;
    case 'not_the_vibe':
      return -0.28;
    case 'next':
      return -0.08;
  }
}

function buildReasonTags(track: Track, session: RadioSession): string[] {
  const tags = [
    session.explorationLevel > 0.5 ? 'fresh-push' : 'steady-fit',
    session.directionShift ? 'route-shift' : 'current-lane',
    track.language
  ];

  if (track.styles.some((style) => (session.tasteProfile.likedStyles[style] ?? 0) > 0)) {
    tags.push('taste-match');
  }

  if (track.source === 'qishui-familiar') {
    tags.push('familiar-pool');
  }

  return tags;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function weightedAverage(current: number, next: number, weight: number): number {
  return current * (1 - weight) + next * weight;
}
