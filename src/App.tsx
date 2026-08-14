import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  AudioLines,
  Pause,
  Play,
  Send,
  Sparkles,
  Star,
  SkipForward,
  X
} from 'lucide-react';
import {
  applyFeedback,
  createProfile,
  createSession,
  recommendNextTrack
} from './domain/recommender';
import { resolveOnlinePlayback } from './domain/audioProvider';
import type { PlaybackInfo } from './domain/audioProvider';
import { LiquidHostOrb } from './LiquidHostOrb';
import { StarDust } from './StarDust';
import type { LiquidHostOrbState } from './LiquidHostOrb';
import {
  createEditorialLine,
  createHostAudioPayload,
  getHostIntentLabel,
  shouldSpeakHostLine
} from './domain/hostAudio';
import {
  clearRadioSnapshot,
  createRadioSnapshot,
  readRadioSnapshot,
  restoreRadioSnapshot,
  writeRadioSnapshot
} from './domain/sessionStorage';
import { mapNeteaseDailyTracks } from './domain/neteaseRecommendations';
import { BASE_TRACK_POOL, mergeTrackPools } from './domain/trackPool';
import { createFallbackLyraChatResult } from './domain/chatProvider';
import type { LyraChatResult } from './domain/chatProvider';
import { ObsidianLavaField } from './ObsidianLavaField';
import type {
  FeedbackType,
  NoveltyAnswer,
  OnboardingAnswers,
  RadioSession,
  Recommendation,
  UserProfile
} from './domain/types';

const moodOptions = ['late-night gloss', 'soft city walk', 'clean focus', 'warm little weirdness'];
const contextOptions = ['coding', 'walking', 'commuting', 'quiet room'];
const noveltyOptions: Array<{ label: string; value: NoveltyAnswer }> = [
  { label: 'Keep one foot familiar', value: 'safe' },
  { label: 'Balanced, but surprise me', value: 'balanced' },
  { label: 'Go stranger', value: 'novel' }
];

const HOST_TEXT_TIMEOUT_MS = 8000;
const CHAT_TIMEOUT_MS = 12000;
const CHAT_VOICE_FALLBACK_MS = 2200;
const MUSIC_VOLUME_FADE_MS = 520;
const NORMAL_MUSIC_VOLUME = 1;
const DUCKED_MUSIC_VOLUME = 0.12;
const INTERLUDE_TRACK_INTERVAL = 3;
const DEFAULT_INPUT_HINT = '告诉我你的心情，或者想听的氛围...';

type HostIntent = 'opening' | 'interlude' | 'transition';
type AdvanceReason = FeedbackType | 'auto_ended';

type HostInterlude = {
  id: number;
  intent: HostIntent;
  feedback: FeedbackType;
  previousTrack: {
    title: string;
    artist: string;
  };
  recommendation: Recommendation;
};

type ChatMessage = {
  id: string;
  role: 'host' | 'user';
  text: string;
  tone?: 'system' | 'normal';
};

type PendingChatRecommendation = {
  feedback: FeedbackType;
  moodText: string;
};

type ChatTrackPreview = Pick<
  Recommendation['track'],
  'title' | 'artist' | 'styles' | 'moods' | 'energy' | 'familiarity'
>;

type AppState =
  | { mode: 'onboarding' }
  | {
      mode: 'radio';
      profile: UserProfile;
      session: RadioSession;
      recommendation: Recommendation;
      hostInterlude?: HostInterlude | null;
    };

const initialAnswers: OnboardingAnswers = {
  mood: moodOptions[0],
  context: contextOptions[0],
  novelty: 'balanced'
};

export default function App() {
  const hostInterludeIdRef = useRef(0);
  const completedTracksSinceInterludeRef = useRef(0);
  const [trackPool, setTrackPool] = useState(BASE_TRACK_POOL);
  const [answers, setAnswers] = useState(initialAnswers);
  const [customMood, setCustomMood] = useState('');
  const [customContext, setCustomContext] = useState('');
  const [appState, setAppState] = useState<AppState>(() => {
    const snapshot = readRadioSnapshot(window.localStorage);
    const restored = snapshot ? restoreRadioSnapshot(snapshot, BASE_TRACK_POOL) : null;

    if (!restored) {
      return { mode: 'onboarding' };
    }

    return {
      mode: 'radio',
      ...restored,
      hostInterlude: null
    };
  });

  const currentAnswers = useMemo(
    () => ({
      mood: customMood.trim() || answers.mood,
      context: customContext.trim() || answers.context,
      novelty: answers.novelty
    }),
    [answers, customContext, customMood]
  );

  const dailyFetchedRef = useRef(false);

  useEffect(() => {
    if (dailyFetchedRef.current) return undefined;
    dailyFetchedRef.current = true;
    let cancelled = false;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4000);

    fetch('/api/netease/recommend/daily', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Failed to load daily recommendations');
        }

        return (await response.json()) as {
          configured?: boolean;
          payload?: unknown;
        };
      })
      .then((result) => {
        if (cancelled || !result.configured) {
          return;
        }

        const nextTracks = mapNeteaseDailyTracks(result.payload);
        if (nextTracks.length >= 8) {
          setTrackPool(mergeTrackPools(nextTracks, BASE_TRACK_POOL));
        }
      })
      .catch(() => {
        // Fall back to the built-in pool when the local NetEase bridge is unavailable.
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, []);

  function startRadio() {
    const profile = createProfile(currentAnswers);
    const session = createSession(profile);
    const recommendation = recommendNextTrack(profile, session, trackPool);
    writeRadioSnapshot(window.localStorage, createRadioSnapshot(profile, session, recommendation));
    completedTracksSinceInterludeRef.current = 0;
    setAppState({
      mode: 'radio',
      profile,
      session,
      recommendation,
      hostInterlude: {
        id: (hostInterludeIdRef.current += 1),
        intent: 'opening',
        feedback: 'next',
        previousTrack: {
          title: recommendation.track.title,
          artist: recommendation.track.artist
        },
        recommendation
      }
    });
  }

  function submitFeedback(feedback: FeedbackType) {
    if (appState.mode !== 'radio') return;

    const nextSession = applyFeedback(appState.session, appState.recommendation.track, feedback);
    const shouldStayOnTrack = feedback === 'like_direction' || feedback === 'not_the_vibe';
    const nextRecommendation = shouldStayOnTrack
      ? appState.recommendation
      : recommendNextTrack(appState.profile, nextSession, trackPool);

    writeRadioSnapshot(
      window.localStorage,
      createRadioSnapshot(appState.profile, nextSession, nextRecommendation)
    );
    setAppState({
      mode: 'radio',
      profile: appState.profile,
      session: nextSession,
      recommendation: nextRecommendation,
      hostInterlude: null
    });
  }

  function handleFeedbackClick(feedback: FeedbackType) {
    if (feedback === 'like_direction' || feedback === 'not_the_vibe') {
      submitFeedback(feedback);
      return;
    }

    advanceTrack(feedback);
  }

  function handleChatRecommendation(feedback: FeedbackType, moodText: string) {
    if (appState.mode !== 'radio') return;

    const nextProfile = moodText.trim()
      ? {
          ...appState.profile,
          moodText: moodText.trim()
        }
      : appState.profile;
    const nextSession = applyFeedback(appState.session, appState.recommendation.track, feedback);
    const nextRecommendation = recommendNextTrack(nextProfile, nextSession, trackPool);

    writeRadioSnapshot(
      window.localStorage,
      createRadioSnapshot(nextProfile, nextSession, nextRecommendation)
    );
    setAppState({
      mode: 'radio',
      profile: nextProfile,
      session: nextSession,
      recommendation: nextRecommendation,
      hostInterlude: null
    });
  }

  function previewChatRecommendation(feedback: FeedbackType, moodText: string): Recommendation | null {
    if (appState.mode !== 'radio') return null;

    const nextProfile = moodText.trim()
      ? {
          ...appState.profile,
          moodText: moodText.trim()
        }
      : appState.profile;
    const nextSession = applyFeedback(appState.session, appState.recommendation.track, feedback);

    return recommendNextTrack(nextProfile, nextSession, trackPool);
  }

  function advanceTrack(reason: AdvanceReason = 'next') {
    if (appState.mode !== 'radio') return;

    const feedback: FeedbackType = reason === 'auto_ended' ? 'next' : reason;
    const nextSession = applyFeedback(appState.session, appState.recommendation.track, feedback);
    const nextRecommendation = recommendNextTrack(appState.profile, nextSession, trackPool);
    const shouldScheduleTimedInterlude = reason === 'auto_ended' && shouldSpeakTimedInterlude();
    const shouldSpeakTransition = reason !== 'auto_ended' && shouldSpeakHostLine(feedback);
    writeRadioSnapshot(
      window.localStorage,
      createRadioSnapshot(appState.profile, nextSession, nextRecommendation)
    );
    setAppState({
      mode: 'radio',
      profile: appState.profile,
      session: nextSession,
      recommendation: nextRecommendation,
      hostInterlude: shouldSpeakTransition || shouldScheduleTimedInterlude
        ? {
            id: (hostInterludeIdRef.current += 1),
            intent: shouldSpeakTransition ? 'transition' : 'interlude',
            feedback,
            previousTrack: {
              title: appState.recommendation.track.title,
              artist: appState.recommendation.track.artist
            },
            recommendation: nextRecommendation
          }
        : null
    });
  }

  function shouldSpeakTimedInterlude() {
    completedTracksSinceInterludeRef.current += 1;

    if (completedTracksSinceInterludeRef.current < INTERLUDE_TRACK_INTERVAL) {
      return false;
    }

    completedTracksSinceInterludeRef.current = 0;
    return true;
  }

  function finishHostLine() {
    setAppState((current) => {
      if (current.mode !== 'radio' || !current.hostInterlude) {
        return current;
      }

      return {
        ...current,
        hostInterlude: null
      };
    });
  }

  return (
    <main className="app-shell">
      <StarDust />
      <NoiseField />
      <div className="scene-vignette" aria-hidden="true" />
      {appState.mode === 'onboarding' ? (
        <OnboardingView
          answers={answers}
          customMood={customMood}
          customContext={customContext}
          onMoodSelect={(value) => {
            setCustomMood('');
            setAnswers((current) => ({ ...current, mood: value }));
          }}
          onContextSelect={(value) => {
            setCustomContext('');
            setAnswers((current) => ({ ...current, context: value }));
          }}
          onMoodInput={setCustomMood}
          onContextInput={setCustomContext}
          onNoveltySelect={(value) => setAnswers((current) => ({ ...current, novelty: value }))}
          onStart={startRadio}
        />
      ) : (
        <RadioView
          state={appState}
          trackPoolSource={trackPool[0]?.source ?? 'online-search'}
          onFeedback={handleFeedbackClick}
          onChatRecommendation={handleChatRecommendation}
          onPreviewChatRecommendation={previewChatRecommendation}
          onAdvance={() => advanceTrack('auto_ended')}
          onHostLineFinished={finishHostLine}
          onRetune={() => {
            clearRadioSnapshot(window.localStorage);
            setAppState({ mode: 'onboarding' });
          }}
        />
      )}
    </main>
  );
}

function OnboardingView({
  answers,
  customMood,
  customContext,
  onMoodSelect,
  onContextSelect,
  onMoodInput,
  onContextInput,
  onNoveltySelect,
  onStart
}: {
  answers: OnboardingAnswers;
  customMood: string;
  customContext: string;
  onMoodSelect: (value: string) => void;
  onContextSelect: (value: string) => void;
  onMoodInput: (value: string) => void;
  onContextInput: (value: string) => void;
  onNoveltySelect: (value: NoveltyAnswer) => void;
  onStart: () => void;
}) {
  return (
    <section className="radio-stage onboarding-stage" aria-labelledby="onboarding-title">
      <div className="glass-panel glass-panel-onboarding">
        <header className="panel-brand-row">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <Star size={16} />
            </span>
            <div>
              <p className="brand-name">Lyra</p>
              <p className="brand-subline">私人 AI 电台</p>
            </div>
          </div>
        </header>

        <div className="panel-copy-block">
          <p className="editorial-line">A quieter station for the hour that belongs to you.</p>
          <h1 id="onboarding-title">把今晚的频率，交给 Lyra 慢慢调准。</h1>
          <p className="panel-intro">
            先告诉我一点你的心情、场景和新鲜度偏好。剩下的，就让这间小小的播音室替你接住。
          </p>
        </div>

        <form
          className="onboarding-form"
          onSubmit={(event) => {
            event.preventDefault();
            onStart();
          }}
        >
          <PromptGroup title="今晚想先靠近哪种气氛？" options={moodOptions}>
            {(option) => (
              <ChoiceButton
                key={option}
                selected={answers.mood === option && !customMood}
                onClick={() => onMoodSelect(option)}
              >
                {formatPresetLabel(option)}
              </ChoiceButton>
            )}
          </PromptGroup>
          <input
            aria-label="custom mood"
            className="mood-input"
            placeholder="或者直接说出你此刻的情绪"
            value={customMood}
            onChange={(event) => onMoodInput(event.target.value)}
          />

          <PromptGroup title="你大概会在什么场景里听？" options={contextOptions}>
            {(option) => (
              <ChoiceButton
                key={option}
                selected={answers.context === option && !customContext}
                onClick={() => onContextSelect(option)}
              >
                {formatPresetLabel(option)}
              </ChoiceButton>
            )}
          </PromptGroup>
          <input
            aria-label="custom context"
            className="mood-input"
            placeholder="比如：写代码、散步、刚回到家"
            value={customContext}
            onChange={(event) => onContextInput(event.target.value)}
          />

          <div className="prompt-group">
            <p>今晚想让 Lyra 带来多少新鲜空气？</p>
            <div className="choice-row">
              {noveltyOptions.map((option) => (
                <ChoiceButton
                  key={option.value}
                  selected={answers.novelty === option.value}
                  onClick={() => onNoveltySelect(option.value)}
                >
                  {option.label}
                </ChoiceButton>
              ))}
            </div>
          </div>

          <button className="primary-action" type="submit" aria-label="Start the station">
            <AudioLines size={18} />
            开始调频
          </button>
        </form>
      </div>
    </section>
  );
}

function PromptGroup({
  title,
  options,
  children
}: {
  title: string;
  options: string[];
  children: (option: string) => ReactNode;
}) {
  return (
    <div className="prompt-group">
      <p>{title}</p>
      <div className="choice-row">{options.map(children)}</div>
    </div>
  );
}

function ChoiceButton({
  selected,
  onClick,
  children
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className={selected ? 'choice-button is-selected' : 'choice-button'}
      type="button"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function RadioView({
  state,
  trackPoolSource,
  onFeedback,
  onChatRecommendation,
  onPreviewChatRecommendation,
  onAdvance,
  onHostLineFinished,
  onRetune
}: {
  state: Extract<AppState, { mode: 'radio' }>;
  trackPoolSource: string;
  onFeedback: (feedback: FeedbackType) => void;
  onChatRecommendation: (feedback: FeedbackType, moodText: string) => void;
  onPreviewChatRecommendation: (feedback: FeedbackType, moodText: string) => Recommendation | null;
  onAdvance: (feedback?: FeedbackType) => void;
  onHostLineFinished: () => void;
  onRetune: () => void;
}) {
  const { recommendation, session, profile } = state;
  const { track, script } = recommendation;
  const hostInterlude = state.hostInterlude;
  const [playback, setPlayback] = useState<PlaybackInfo | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );
  const [autoplayState, setAutoplayState] = useState<
    'idle' | 'attempted' | 'playing' | 'paused' | 'blocked'
  >('idle');
  const [hostAudioUrl, setHostAudioUrl] = useState<string | null>(null);
  const [hostAudioSubtitle, setHostAudioSubtitle] = useState('');
  const [hostInterludeText, setHostInterludeText] = useState('');
  const [hostAudioError, setHostAudioError] = useState('');
  const [hostAudioStatus, setHostAudioStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [chatAudioUrl, setChatAudioUrl] = useState<string | null>(null);
  const [isVoiceSpeaking, setIsVoiceSpeaking] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [inputHint] = useState(DEFAULT_INPUT_HINT);
  const [feedbackNotice, setFeedbackNotice] = useState('');
  const [isHostTyping, setIsHostTyping] = useState(false);
  const [showLyraProfile, setShowLyraProfile] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'host-welcome',
      role: 'host',
      text: '我是 Lyra。你可以先发一句心情、场景，或者只丢一个关键词给我。'
    },
    {
      id: 'host-current-track',
      role: 'host',
      tone: 'system',
      text: `现在先陪你听 ${track.title}。你说心情、场景或者想换的方向，我会一起调下一首。`
    }
  ]);
  const hostAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onAdvanceRef = useRef(onAdvance);
  const autoAdvanceTriggeredRef = useRef(false);
  const conversationThreadRef = useRef<HTMLDivElement | null>(null);
  const activeVoiceCountRef = useRef(0);
  const pendingChatRecommendationRef = useRef<PendingChatRecommendation | null>(null);
  const chatVoiceFallbackTimerRef = useRef<number | null>(null);
  const chatVoiceRequestIdRef = useRef(0);
  const volumeRampRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    onAdvanceRef.current = onAdvance;
  }, [onAdvance]);

  useLayoutEffect(() => {
    const thread = conversationThreadRef.current;
    if (!thread) {
      return;
    }

    thread.scrollTop = thread.scrollHeight;
  }, [chatMessages, isHostTyping]);

  useEffect(() => {
    if (!feedbackNotice) return undefined;

    const timeout = window.setTimeout(() => setFeedbackNotice(''), 1800);
    return () => window.clearTimeout(timeout);
  }, [feedbackNotice]);

  const shouldDuckMusic = isVoiceSpeaking;
  const targetMusicVolume = shouldDuckMusic ? DUCKED_MUSIC_VOLUME : NORMAL_MUSIC_VOLUME;

  function applyMusicVolume(audio = audioRef.current, volume = targetMusicVolume) {
    if (audio) {
      audio.volume = volume;
    }
  }

  function restoreMusicVolume() {
    rampMusicVolume(NORMAL_MUSIC_VOLUME);
  }

  function rampMusicVolume(volume: number, durationMs = MUSIC_VOLUME_FADE_MS) {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (volumeRampRef.current) {
      window.cancelAnimationFrame(volumeRampRef.current);
      volumeRampRef.current = null;
    }

    const startVolume = audio.volume;
    const startTime = window.performance.now();

    const step = (timestamp: number) => {
      const progress = Math.min(1, (timestamp - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      audio.volume = startVolume + (volume - startVolume) * eased;

      if (progress < 1) {
        volumeRampRef.current = window.requestAnimationFrame(step);
        return;
      }

      volumeRampRef.current = null;
    };

    volumeRampRef.current = window.requestAnimationFrame(step);
  }

  function beginVoiceDucking() {
    activeVoiceCountRef.current += 1;
    setIsVoiceSpeaking(true);
  }

  function endVoiceDucking() {
    activeVoiceCountRef.current = Math.max(0, activeVoiceCountRef.current - 1);
    setIsVoiceSpeaking(activeVoiceCountRef.current > 0);
  }

  function consumePendingChatRecommendation() {
    if (chatVoiceFallbackTimerRef.current) {
      window.clearTimeout(chatVoiceFallbackTimerRef.current);
      chatVoiceFallbackTimerRef.current = null;
    }

    const pending = pendingChatRecommendationRef.current;
    if (!pending) {
      return;
    }

    pendingChatRecommendationRef.current = null;
    onChatRecommendation(pending.feedback, pending.moodText);
  }

  function setMusicAudioRef(audio: HTMLAudioElement | null) {
    audioRef.current = audio;
    applyMusicVolume(audio);
  }

  useLayoutEffect(() => {
    rampMusicVolume(targetMusicVolume);
  }, [targetMusicVolume, playback?.streamUrl]);

  useEffect(() => {
    return () => {
      if (volumeRampRef.current) {
        window.cancelAnimationFrame(volumeRampRef.current);
      }
      if (chatVoiceFallbackTimerRef.current) {
        window.clearTimeout(chatVoiceFallbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hostInterlude) {
      setHostAudioUrl(null);
      setHostAudioSubtitle('');
      setHostInterludeText('');
      setHostAudioStatus('idle');
      setHostAudioError('');
      return;
    }

    let cancelled = false;
    const interlude = hostInterlude;
    setHostAudioStatus('loading');
    setHostAudioError('');
    setHostInterludeText(interlude.recommendation.script.en);
    setHostAudioSubtitle(interlude.recommendation.script.zh);
    setHostAudioUrl(null);

    async function prepareAndSpeakHostLine() {
      const textResult = await fetchHostTextWithFallback({
        message: interlude.feedback === 'next' ? '切歌' : '你知道我喜欢什么歌吗？',
        currentTrack: interlude.previousTrack,
        nextTrack: {
          title: interlude.recommendation.track.title,
          artist: interlude.recommendation.track.artist
        },
        intent: interlude.intent,
        feedback: interlude.feedback,
        moodText: profile.moodText,
        contextText: profile.contextText,
        fallbackScript: {
          en: interlude.recommendation.script.en,
          zh: interlude.recommendation.script.zh
        }
      });

      if (cancelled) {
        return;
      }

      setHostInterludeText(textResult.en);
      setHostAudioSubtitle(textResult.zh);

      const audioPayload = createHostAudioPayload({
        ...interlude.recommendation.script,
        en: textResult.en,
        zh: textResult.zh
      });

      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(audioPayload)
      });

      if (!response.ok) {
        const errorBody = (await response.json()) as { error?: string };
        throw new Error(errorBody.error ?? 'TTS request failed');
      }

      const result = (await response.json()) as {
        audioBase64: string;
        mimeType: string;
        subtitle: string;
      };

      if (cancelled) {
        return;
      }

      setHostAudioUrl(`data:${result.mimeType};base64,${result.audioBase64}`);
      setHostAudioSubtitle(result.subtitle);
      setHostAudioStatus('ready');
    }

    prepareAndSpeakHostLine().catch((error: unknown) => {
      if (cancelled) {
        return;
      }

      setHostAudioError(readableHostAudioError(error));
      setHostAudioStatus('error');
    });

    return () => {
      cancelled = true;
    };
  }, [hostInterlude, profile.contextText, profile.moodText]);

  useEffect(() => {
    if (hostAudioStatus !== 'ready' || !hostAudioUrl || !hostAudioRef.current) {
      return;
    }

    const audio = hostAudioRef.current;
    let didStartSpeaking = false;
    const handleEnded = () => {
      if (didStartSpeaking) {
        didStartSpeaking = false;
        endVoiceDucking();
      }
      onHostLineFinished();
    };
    const handleError = () => {
      if (didStartSpeaking) {
        didStartSpeaking = false;
        endVoiceDucking();
      }
      onHostLineFinished();
    };
    const handlePlaying = () => {
      if (didStartSpeaking) {
        return;
      }

      didStartSpeaking = true;
      beginVoiceDucking();
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    audio.addEventListener('playing', handlePlaying);

    let disposed = false;
    const attemptPlay = () => {
      if (disposed) return;
      audio.play().catch((err) => {
        console.error('[Lyra] Host audio play failed:', err);
        if (!disposed) onHostLineFinished();
      });
    };

    if (audio.readyState >= 3) {
      attemptPlay();
    } else {
      audio.addEventListener('canplay', attemptPlay, { once: true });
    }

    return () => {
      disposed = true;
      if (didStartSpeaking) {
        didStartSpeaking = false;
        endVoiceDucking();
      }
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('canplay', attemptPlay);
    };
  }, [hostAudioStatus, hostAudioUrl, onHostLineFinished]);

  useEffect(() => {
    if (!chatAudioUrl || !chatAudioRef.current) {
      return;
    }

    const audio = chatAudioRef.current;
    let didStartSpeaking = false;
    const handlePlaying = () => {
      if (didStartSpeaking) {
        return;
      }

      didStartSpeaking = true;
      beginVoiceDucking();
      consumePendingChatRecommendation();
    };
    const handleFinished = () => {
      if (didStartSpeaking) {
        didStartSpeaking = false;
        endVoiceDucking();
      }

      consumePendingChatRecommendation();
      setChatAudioUrl(null);
    };

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('ended', handleFinished);
    audio.addEventListener('error', handleFinished);

    let chatDisposed = false;
    const attemptChatPlay = () => {
      if (chatDisposed) return;
      audio.play().catch((err) => {
        console.error('[Lyra] Chat audio play failed:', err);
        if (!chatDisposed) handleFinished();
      });
    };

    if (audio.readyState >= 3) {
      attemptChatPlay();
    } else {
      audio.addEventListener('canplay', attemptChatPlay, { once: true });
    }

    return () => {
      chatDisposed = true;
      if (didStartSpeaking) {
        didStartSpeaking = false;
        endVoiceDucking();
      }

      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('ended', handleFinished);
      audio.removeEventListener('error', handleFinished);
      audio.removeEventListener('canplay', attemptChatPlay);
    };
  }, [chatAudioUrl]);

  useEffect(() => {
    if (playbackStatus !== 'ready' || !audioRef.current) {
      return;
    }

    const audio = audioRef.current;
    autoAdvanceTriggeredRef.current = false;
    applyMusicVolume(audio);
    const triggerAdvance = () => {
      if (autoAdvanceTriggeredRef.current) {
        return;
      }

      autoAdvanceTriggeredRef.current = true;
      onAdvanceRef.current();
    };
    const handleEnded = () => triggerAdvance();
    const handleTimeUpdate = () => {
      if (autoAdvanceTriggeredRef.current) {
        return;
      }

      if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
        return;
      }

      if (audio.currentTime >= audio.duration - 0.25) {
        triggerAdvance();
      }
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    setAutoplayState('attempted');
    audio
      .play()
      .then(() => setAutoplayState('playing'))
      .catch(() => setAutoplayState('blocked'));

    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.pause();
    };
  }, [playbackStatus, playback?.streamUrl]);

  const playbackRequestedTrackRef = useRef<string | null>(null);

  useEffect(() => {
    if (playbackRequestedTrackRef.current === track.id) return undefined;
    playbackRequestedTrackRef.current = track.id;
    let cancelled = false;

    setPlaybackStatus('loading');
    setPlayback(null);
    setAutoplayState('idle');

    resolveOnlinePlayback(track).then((nextPlayback) => {
      if (cancelled) {
        return;
      }

      setPlayback(nextPlayback);
      setPlaybackStatus(nextPlayback ? 'ready' : 'unavailable');
    });

    return () => {
      cancelled = true;
    };
  }, [track]);

  const hostIntentLabel = hostInterlude ? getHostIntentLabel(hostInterlude.intent) : '静静陪你';
  const editorialLine = createEditorialLine(profile.contextText, profile.moodText);
  const panelState = isVoiceSpeaking ? 'speaking' : 'resting';
  const isMusicPlaying = autoplayState === 'playing' || autoplayState === 'attempted';
  const orbState: LiquidHostOrbState =
    isVoiceSpeaking ? 'speaking' : isMusicPlaying ? 'music' : 'paused';
  const orbMotion = {
    mode: orbState,
    voiceLevel: orbState === 'speaking' ? 0.42 : orbState === 'music' ? 0.28 : 0
  };
  const hostMessages = chatMessages.filter((message) => message.role === 'host');
  const userMessages = chatMessages.filter((message) => message.role === 'user');
  const latestHostMessage = hostMessages[hostMessages.length - 1];
  const latestUserMessage = userMessages[userMessages.length - 1];
  const currentLyraLine = isHostTyping
    ? 'Lyra 正在听这句话里的情绪。'
    : hostInterludeText || latestHostMessage?.text || script.zh;
  const visibleDialogueMessages = [
    ...chatMessages.filter((message) => message.id !== 'host-welcome').slice(-5),
    ...(isHostTyping
      ? [{
          id: 'host-typing',
          role: 'host' as const,
          text: 'Lyra 正在听这句话里的情绪。',
          tone: 'system' as const
        }]
      : [])
  ];
  const dialogueMessages =
    visibleDialogueMessages.length > 0
      ? visibleDialogueMessages
      : [{
          id: 'host-current-line',
          role: 'host' as const,
          text: currentLyraLine,
          tone: 'system' as const
        }];
  const contextualActions: Array<{ type: FeedbackType; label: string; ariaLabel?: string }> = [
    { type: 'like_direction', label: '＋收下', ariaLabel: '喜欢这个方向' },
    { type: 'not_the_vibe', label: '－偏了', ariaLabel: '不太对味' },
    { type: 'next', label: '×换歌', ariaLabel: '对话里换一首' }
  ];

  async function handleInputSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedInput = inputValue.trim();
    if (!trimmedInput) {
      return;
    }

    const sentAt = Date.now();
    const userMessage: ChatMessage = {
      id: `user-${sentAt}`,
      role: 'user',
      text: trimmedInput
    };
    const nextConversation = [...chatMessages, userMessage].slice(-8);

    setChatMessages((current) => [
      ...current,
      userMessage
    ].slice(-8));
    setIsHostTyping(true);
    setInputValue('');

    const previewResult = createFallbackLyraChatResult(trimmedInput);
    const previewRecommendation =
      previewResult.shouldChangeTrack && isFeedbackType(previewResult.feedback)
        ? onPreviewChatRecommendation(
            previewResult.feedback,
            previewResult.moodText || trimmedInput
          )
        : null;

    try {
      const result = await requestLyraChat({
        message: trimmedInput,
        conversation: nextConversation,
        profile: {
          moodText: profile.moodText,
          contextText: profile.contextText
        },
        currentTrack: {
          title: track.title,
          artist: track.artist,
          styles: track.styles,
          moods: track.moods,
          energy: track.energy,
          familiarity: track.familiarity
        },
        nextTrack: previewRecommendation ? toChatTrackPreview(previewRecommendation.track) : undefined
      });
      const hostReply: ChatMessage = {
        id: `host-reply-${sentAt}`,
        role: 'host',
        text: result.reply
      };

      setChatMessages((current) => [
        ...current,
        hostReply
      ].slice(-8));

      const pendingRecommendation =
        result.shouldChangeTrack && isFeedbackType(result.feedback)
          ? {
              feedback: result.feedback,
              moodText: result.moodText || trimmedInput
            }
          : null;
      speakChatReply(result.reply, pendingRecommendation);
    } catch {
      const fallback = createFallbackLyraChatResult(trimmedInput);
      const fallbackMessage: ChatMessage = {
        id: `host-reply-${sentAt}`,
        role: 'host',
        text: fallback.reply
      };

      setChatMessages((current) => [
        ...current,
        fallbackMessage
      ].slice(-8));

      const pendingRecommendation =
        fallback.shouldChangeTrack && isFeedbackType(fallback.feedback)
          ? {
              feedback: fallback.feedback,
              moodText: fallback.moodText || trimmedInput
            }
          : null;
      speakChatReply(fallback.reply, pendingRecommendation);
    } finally {
      setIsHostTyping(false);
    }
  }

  function speakChatReply(text: string, pendingRecommendation: PendingChatRecommendation | null) {
    const requestId = chatVoiceRequestIdRef.current + 1;
    chatVoiceRequestIdRef.current = requestId;
    pendingChatRecommendationRef.current = pendingRecommendation;

    if (chatVoiceFallbackTimerRef.current) {
      window.clearTimeout(chatVoiceFallbackTimerRef.current);
      chatVoiceFallbackTimerRef.current = null;
    }

    if (pendingRecommendation) {
      chatVoiceFallbackTimerRef.current = window.setTimeout(() => {
        if (chatVoiceRequestIdRef.current !== requestId) {
          return;
        }

        consumePendingChatRecommendation();
        setChatAudioUrl(null);
      }, CHAT_VOICE_FALLBACK_MS);
    }

    requestLyraSpeech(text)
      .then((result) => {
        if (
          chatVoiceRequestIdRef.current !== requestId ||
          (pendingRecommendation && !pendingChatRecommendationRef.current)
        ) {
          return;
        }

        setChatAudioUrl(`data:${result.mimeType};base64,${result.audioBase64}`);
      })
      .catch(() => {
        if (chatVoiceRequestIdRef.current !== requestId) {
          return;
        }

        consumePendingChatRecommendation();
        setChatAudioUrl(null);
      });
  }

  function handleFeedbackWithNotice(feedback: FeedbackType) {
    if (feedback === 'like_direction') {
      setFeedbackNotice('收到，我们沿着这个方向多走一会儿。');
    } else if (feedback === 'not_the_vibe') {
      setFeedbackNotice('知道了，下次避开这股味道。');
    } else if (feedback === 'too_familiar') {
      setFeedbackNotice('调频中，换一阵更陌生的风。');
    } else if (feedback === 'more_novel') {
      setFeedbackNotice('好，今晚让空气更新鲜一点。');
    } else {
      setFeedbackNotice('正在切到下一首。');
    }

    onFeedback(feedback);
  }

  function toggleMusicPlayback() {
    if (playbackStatus !== 'ready' || !audioRef.current) {
      return;
    }

    const audio = audioRef.current;

    if (audio.paused) {
      audio
        .play()
        .then(() => setAutoplayState('playing'))
        .catch(() => setAutoplayState('blocked'));
      return;
    }

    audio.pause();
    setAutoplayState('paused');
  }

  return (
    <section
      className={panelState === 'speaking' ? 'radio-stage is-speaking' : 'radio-stage'}
      aria-labelledby="track-title"
    >
      <aside
        className="side-chat-panel soundfield-stage"
        aria-label="Lyra"
      >
        <div className="side-chat-fade" aria-hidden="true" />
        <header className="conversation-toolbar soundfield-toolbar">
          <div>
            <p>Lyra</p>
            <span className="conversation-meta">{hostIntentLabel}</span>
            </div>
            </header>

        <div className="conversation-thread soundfield-memory" ref={conversationThreadRef} aria-live="polite">
          <span className="sr-only soundfield-live-copy">
            {[latestUserMessage?.text, latestHostMessage?.text].filter(Boolean).join(' ')}
          </span>
        </div>

        <div className="soundfield-traces" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>

        <div className="soundfield-focus">
          <div className="soundfield-copy">
            <div className="soundfield-dialogue" aria-label="Lyra 对话">
              {dialogueMessages.map((message) => (
                <div
                  className={
                    message.role === 'user'
                      ? 'dialogue-line dialogue-line-user'
                      : 'dialogue-line dialogue-line-host'
                  }
                  key={message.id}
                >
                  <span>{message.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <form className="listener-input-row side-chat-input" onSubmit={handleInputSubmit} autoComplete="off">
          <label className="sr-only" htmlFor="listener-input">
            告诉 Lyra 你的心情
          </label>
          <div className="listener-input-shell">
            <Sparkles size={16} />
            <input
              id="listener-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-form-type="other"
              data-lpignore="true"
              data-1p-ignore="true"
              value={inputValue}
              placeholder={inputHint}
              onChange={(event) => setInputValue(event.target.value)}
            />
            <button type="submit" className="listener-send">
              <Send size={16} />
            </button>
          </div>
        </form>
      </aside>

      <div className="lyra-player-cluster">
        <div className="player-orb">
          <LiquidHostOrb motion={orbMotion} />
          <button
            className="orb-detail-trigger"
            type="button"
            onClick={(event) => {
              event.currentTarget.blur();
              setShowLyraProfile(true);
            }}
            aria-label="打开 Lyra 详情"
          />
        </div>

        <div className="glass-panel center-radio-panel edge-listening-hud">
        <section className="now-playing-strip" aria-label="当前播放">
          <div className="now-playing-copy">
            <div className="now-playing-title-row">
              <h1 id="track-title">{track.title}</h1>
              <p>
                {track.artist} · {track.language === 'zh' ? '中文' : 'English'}
                {track.styles[0] ? ` · ${track.styles[0]}` : ''}
              </p>
            </div>
          </div>
          <div className="hud-transport">
            <div
              className={isMusicPlaying ? 'now-playing-progress is-flowing' : 'now-playing-progress'}
              aria-hidden="true"
              data-testid="flowing-progress-signal"
            >
              <span />
            </div>
            <button
              className="music-toggle"
              type="button"
              onClick={toggleMusicPlayback}
              disabled={playbackStatus !== 'ready'}
              aria-label={isMusicPlaying ? '暂停音乐' : '继续播放音乐'}
            >
              {isMusicPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              className="edge-next-control"
              type="button"
              onClick={() => handleFeedbackWithNotice('next')}
              aria-label="下一首"
            >
              <SkipForward size={14} aria-hidden="true" />
            </button>
          </div>
          {playbackStatus === 'ready' && playback ? (
            <audio
              ref={setMusicAudioRef}
              className="sr-only-audio"
              key={track.id}
              controls
              src={playback.streamUrl}
              data-autoplay-state={autoplayState}
              data-testid="music-player"
            >
              Your browser does not support audio playback.
            </audio>
          ) : null}
          {playbackStatus === 'loading' ? (
            <div className="fallback-link" aria-live="polite">
              正在找这首歌的在线音源
            </div>
          ) : null}
          {playbackStatus === 'unavailable' ? (
            <a className="fallback-link" href={track.externalUrl} target="_blank" rel="noreferrer">
              打开歌曲来源
            </a>
          ) : null}
        </section>

        {hostAudioStatus === 'error' && hostAudioError ? (
          <p className="host-inline-error">Lyra 这次没连上声音，音乐先继续。{hostAudioError}</p>
        ) : null}
        {feedbackNotice ? <p className="feedback-notice">{feedbackNotice}</p> : null}

        <div className="hud-actions">
          <div className="context-action-row" aria-label="context feedback controls">
            {contextualActions.map((action) => (
              <button
                key={action.type}
                type="button"
                aria-label={action.ariaLabel}
                onClick={() => handleFeedbackWithNotice(action.type)}
              >
                {action.label}
              </button>
            ))}
          </div>
          <button className="ghost-action" type="button" onClick={onRetune} aria-label="重新调频">
            ↻ 重新调频
          </button>
        </div>
        </div>
        <p className="player-flow-status">
          {hostInterlude ? '音乐已压低' : '音乐继续流动'}
        </p>
      </div>

      {hostInterlude ? (
        <div className="secondary-actions">
          <audio ref={hostAudioRef} className="sr-only-audio" src={hostAudioUrl ?? undefined} data-testid="host-player">
            Your browser does not support audio playback.
          </audio>
          <button className="ghost-action" type="button" onClick={onHostLineFinished}>
            先听歌
          </button>
        </div>
      ) : null}
      {chatAudioUrl ? (
        <audio ref={chatAudioRef} className="sr-only-audio" src={chatAudioUrl} data-testid="chat-player">
          Your browser does not support audio playback.
        </audio>
      ) : null}

      {showLyraProfile ? (
        <LyraProfileOverlay
          trackCount={session.history.length}
          onClose={() => setShowLyraProfile(false)}
        />
      ) : null}
    </section>
  );
}

function LyraProfileOverlay({
  trackCount,
  onClose
}: {
  trackCount: number;
  onClose: () => void;
}) {
  const [orbReady, setOrbReady] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setOrbReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className="lyra-profile-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="关于 Lyra"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="lyra-profile-card">
        <button className="lyra-profile-close" type="button" onClick={onClose} aria-label="关闭">
          <X size={16} />
        </button>

        <div className="lyra-profile-orb" aria-label="Lyra 的声音形象">
          <LiquidHostOrb state="speaking" renderMode={orbReady ? 'hybrid' : 'canvas'} />
        </div>

        <h2 className="lyra-profile-name">Lyra</h2>
        <p className="lyra-profile-role">你的深夜电台主持人</p>

        <div className="lyra-profile-story">
          <p>
            Lyra 出生在一个快要关门的唱片店里。店主离开后，她留下来守着满屋子没人听的歌。
            后来有人给她装上了耳朵和嗓子，她就开始在深夜营业——不卖唱片，只陪人听歌。
          </p>
          <p>
            她不按热度放歌，也不信算法榜单。她更在意你进门时的表情：是累了，还是想清醒一点；
            是想被熟悉的声音包住，还是想去一个没去过的地方。你说一句，她就调一点。
          </p>
          <p>
            她记性不算好，今晚过去就忘了大半。但她会记住你说「收下」时的那种方向，
            下次你再来，她会从那里继续往前找。
          </p>
        </div>

        <p className="lyra-profile-footnote">
          今晚陪你听了 {Math.max(trackCount, 1)} 首 · 她还在找下一首
        </p>
      </div>
    </div>
  );
}

function NoiseField() {
  return (
    <div className="noise-field" aria-hidden="true">
      <ObsidianLavaField />
      <svg className="lava-filter-defs" width="0" height="0" focusable="false">
        <filter id="lyra-lava-distortion" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.006 0.018"
            numOctaves="3"
            seed="17"
            result="lavaNoise"
          >
            <animate
              attributeName="baseFrequency"
              dur="22s"
              values="0.006 0.018;0.012 0.028;0.008 0.015;0.006 0.018"
              repeatCount="indefinite"
            />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="lavaNoise" scale="46" xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </svg>
      <span className="noise-wave noise-wave-a" />
      <span className="noise-wave noise-wave-b" />
      <span className="noise-scanline" />
    </div>
  );
}

function formatTrackPoolSource(source: string): string {
  if (source === 'netease-daily') {
    return '网易云推荐池';
  }

  return '本地推荐池';
}

function formatPresetLabel(value: string): string {
  switch (value) {
    case 'late-night gloss':
      return '夜色一点点落下来';
    case 'soft city walk':
      return '柔软地穿过城市';
    case 'clean focus':
      return '想要更清爽的专注';
    case 'warm little weirdness':
      return '温柔里带一点古怪';
    case 'coding':
      return '写代码';
    case 'walking':
      return '散步';
    case 'commuting':
      return '通勤路上';
    case 'quiet room':
      return '一个安静的房间';
    default:
      return value;
  }
}

function getPlaybackLabel(
  playbackStatus: 'loading' | 'ready' | 'unavailable',
  autoplayState: 'idle' | 'attempted' | 'playing' | 'paused' | 'blocked'
): string {
  if (playbackStatus === 'loading') {
    return '正在找音源';
  }

  if (playbackStatus === 'unavailable') {
    return '当前音源不可用';
  }

  if (autoplayState === 'blocked') {
    return '浏览器阻止自动播放';
  }

  if (autoplayState === 'playing') {
    return '正在播放';
  }

  if (autoplayState === 'paused') {
    return '已暂停';
  }

  return '准备播放';
}

function fetchWithTimeout(
  input: RequestInfo | URL,
  timeoutMs: number,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  return fetch(input, {
    ...init,
    signal: controller.signal
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });
}

async function fetchHostTextWithFallback(input: {
  intent: HostIntent;
  message: string;
  currentTrack: {
    title: string;
    artist: string;
  };
  nextTrack: {
    title: string;
    artist: string;
  };
  feedback: FeedbackType;
  moodText: string;
  contextText: string;
  fallbackScript: {
    en: string;
    zh: string;
  };
}): Promise<{ en: string; zh: string }> {
  try {
    const response = await fetchWithTimeout('/api/host-text', HOST_TEXT_TIMEOUT_MS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(input)
    });

    if (!response.ok) {
      return input.fallbackScript;
    }

    return (await response.json()) as { en: string; zh: string };
  } catch {
    return input.fallbackScript;
  }
}

async function requestLyraChat(input: {
  message: string;
  conversation: ChatMessage[];
  profile: Pick<UserProfile, 'moodText' | 'contextText'>;
  currentTrack: {
    title: string;
    artist: string;
    styles: string[];
    moods: string[];
    energy: number;
    familiarity: number;
  };
  nextTrack?: ChatTrackPreview;
}): Promise<LyraChatResult> {
  const response = await fetchWithTimeout('/api/chat', CHAT_TIMEOUT_MS, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ...input,
      conversation: input.conversation.map((message) => ({
        role: message.role,
        text: message.text
      }))
    })
  });

  if (!response.ok) {
    throw new Error('Lyra chat request failed');
  }

  return (await response.json()) as LyraChatResult;
}

function toChatTrackPreview(track: Recommendation['track']): ChatTrackPreview {
  return {
    title: track.title,
    artist: track.artist,
    styles: track.styles,
    moods: track.moods,
    energy: track.energy,
    familiarity: track.familiarity
  };
}

async function requestLyraSpeech(text: string): Promise<{
  audioBase64: string;
  mimeType: string;
  subtitle: string;
}> {
  const response = await fetchWithTimeout('/api/tts', HOST_TEXT_TIMEOUT_MS, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text,
      subtitle: text
    })
  });

  if (!response.ok) {
    throw new Error('Lyra speech request failed');
  }

  return (await response.json()) as {
    audioBase64: string;
    mimeType: string;
    subtitle: string;
  };
}

function isFeedbackType(value: LyraChatResult['feedback']): value is FeedbackType {
  return (
    value === 'like_direction' ||
    value === 'not_the_vibe' ||
    value === 'too_familiar' ||
    value === 'more_novel' ||
    value === 'next'
  );
}

function readableHostAudioError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'Voice generation timed out.';
  }

  if (error instanceof Error && error.message.includes('aborted')) {
    return 'Voice generation timed out.';
  }

  return error instanceof Error ? error.message : 'Unknown TTS error';
}
