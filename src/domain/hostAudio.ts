import type { FeedbackType, HostScript } from './types';

export interface HostAudioPayload {
  text: string;
  subtitle: string;
}

export interface HostDisplayCopy {
  line: string;
  subtitle: string;
}

type HostAudioStatus = 'idle' | 'loading' | 'ready' | 'error';
type HostIntent = 'opening' | 'interlude' | 'transition';

export function shouldSpeakHostLine(feedback: FeedbackType): boolean {
  return feedback === 'next' || feedback === 'more_novel' || feedback === 'too_familiar';
}

export function createHostAudioPayload(script: HostScript): HostAudioPayload {
  return {
    text: script.en,
    subtitle: script.zh
  };
}

export function createHostDisplayCopy(script: Pick<HostScript, 'en' | 'zh'>): HostDisplayCopy {
  const line = script.en.trim();
  const subtitle = script.zh.trim();

  return {
    line,
    subtitle: subtitle && subtitle !== line ? subtitle : ''
  };
}

export function getHostStatusLabel(status: HostAudioStatus, hasHostInterlude: boolean): string {
  if (!hasHostInterlude) {
    return '音乐继续流动';
  }

  switch (status) {
    case 'loading':
      return '生成主持词中';
    case 'ready':
      return 'Lyra 正在说';
    case 'error':
      return '语音暂时失败，音乐继续';
    case 'idle':
    default:
      return '主持人准备开口';
  }
}

export function getHostIntentLabel(intent: HostIntent): string {
  switch (intent) {
    case 'opening':
      return '开场';
    case 'transition':
      return '换歌转场';
    case 'interlude':
    default:
      return '中途插播';
  }
}

export function createEditorialLine(contextText: string, moodText: string): string {
  const context = contextText.trim().toLowerCase();
  const mood = moodText.trim().toLowerCase();

  if (mood.includes('warm little weirdness')) {
    return 'A soft signal for the beautiful strange.';
  }

  if (context.includes('quiet room')) {
    return 'A gentle frequency for the room you are in.';
  }

  if (context.includes('walking')) {
    return 'A slow signal for the road under your feet.';
  }

  if (context.includes('commuting')) {
    return 'A softer signal for the way between places.';
  }

  if (mood.includes('clean focus')) {
    return 'A quiet station for a mind that wants clear air.';
  }

  if (mood.includes('soft city walk')) {
    return 'A soft signal for streets that have finally quieted down.';
  }

  return 'A gentle signal for the hour that is finally yours.';
}
