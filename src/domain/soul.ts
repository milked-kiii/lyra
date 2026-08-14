import type { FeedbackType } from './types';

export const LYRA_SOUL = {
  persona: 'lyra',
  voice: 'restrained-clever',
  forbiddenPublicCopy: [
    'because',
    'recommend',
    'algorithm',
    'similar to',
    '因为',
    '推荐',
    '算法',
    '相似'
  ],
  intents: {
    stationOpen: 'station-open',
    laneAffirmation: 'lane-affirmation',
    noveltyPush: 'novelty-push',
    routeCorrection: 'route-correction',
    skipRecovery: 'skip-recovery'
  }
} as const;

export function intentForFeedback(feedback?: FeedbackType): string {
  switch (feedback) {
    case 'like_direction':
      return LYRA_SOUL.intents.laneAffirmation;
    case 'too_familiar':
    case 'more_novel':
      return LYRA_SOUL.intents.noveltyPush;
    case 'not_the_vibe':
      return LYRA_SOUL.intents.routeCorrection;
    case 'next':
      return LYRA_SOUL.intents.skipRecovery;
    default:
      return LYRA_SOUL.intents.stationOpen;
  }
}
