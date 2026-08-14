export type Language = 'en' | 'zh' | 'ja' | 'ko' | 'fr' | 'es';

export type FeedbackType =
  | 'like_direction'
  | 'not_the_vibe'
  | 'too_familiar'
  | 'more_novel'
  | 'next';

export type NoveltyAnswer = 'safe' | 'balanced' | 'novel';

export interface OnboardingAnswers {
  mood: string;
  context: string;
  novelty: NoveltyAnswer;
}

export interface UserProfile {
  moodText: string;
  contextText: string;
  languagePriority: Language[];
  excludedStyles: string[];
  explorationTarget: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  language: Language;
  styles: string[];
  moods: string[];
  energy: number;
  familiarity: number;
  source: string;
  streamUrl: string;
  externalUrl: string;
  playable: boolean;
}

export interface RadioSession {
  explorationLevel: number;
  skipStreak: number;
  routeConfidence: number;
  directionShift: boolean;
  tasteProfile: TasteProfile;
  history: Array<{
    trackId: string;
    language: Language;
    feedback: FeedbackType;
  }>;
}

export interface TasteProfile {
  likedStyles: Record<string, number>;
  rejectedStyles: Record<string, number>;
  languageAffinity: Partial<Record<Language, number>>;
  energyTarget: number;
}

export interface HostScript {
  en: string;
  zh: string;
  intent: string;
  persona: string;
  voice: string;
}

export interface Recommendation {
  track: Track;
  script: HostScript;
  reasonTags: string[];
}
