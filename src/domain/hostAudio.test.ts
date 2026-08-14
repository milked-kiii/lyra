import { describe, expect, it } from 'vitest';
import {
  createEditorialLine,
  createHostAudioPayload,
  createHostDisplayCopy,
  getHostIntentLabel,
  getHostStatusLabel,
  shouldSpeakHostLine
} from './hostAudio';

describe('host audio payload', () => {
  it('builds a tts payload from the host script', () => {
    const payload = createHostAudioPayload({
      en: '灯先别开太亮，这首知道该落在哪。它会慢慢把房间里的边角照出来。',
      zh: '灯先别开太亮，这首知道该落在哪。它会慢慢把房间里的边角照出来。',
      intent: 'station-open',
      persona: 'lyra',
      voice: 'restrained-clever'
    });

    expect(payload.text).toContain('灯先别开太亮');
    expect(payload.subtitle).toContain('灯先别开太亮');
    expect(payload.text).toBe(payload.subtitle);
  });

  it('only speaks on track changes, not like/dislike acknowledgements', () => {
    expect(shouldSpeakHostLine('like_direction')).toBe(false);
    expect(shouldSpeakHostLine('not_the_vibe')).toBe(false);
    expect(shouldSpeakHostLine('next')).toBe(true);
    expect(shouldSpeakHostLine('more_novel')).toBe(true);
  });

  it('does not show duplicate subtitles when both legacy fields contain Chinese speech', () => {
    const display = createHostDisplayCopy({
      en: '这首歌先别急着抓重点，听它慢慢铺开。',
      zh: '这首歌先别急着抓重点，听它慢慢铺开。'
    });

    expect(display).toEqual({
      line: '这首歌先别急着抓重点，听它慢慢铺开。',
      subtitle: ''
    });
  });

  it('maps host states to localized status labels', () => {
    expect(getHostStatusLabel('idle', false)).toBe('音乐继续流动');
    expect(getHostStatusLabel('loading', true)).toBe('生成主持词中');
    expect(getHostStatusLabel('ready', true)).toBe('Lyra 正在说');
    expect(getHostStatusLabel('error', true)).toBe('语音暂时失败，音乐继续');
  });

  it('maps host intents to localized labels', () => {
    expect(getHostIntentLabel('opening')).toBe('开场');
    expect(getHostIntentLabel('transition')).toBe('换歌转场');
    expect(getHostIntentLabel('interlude')).toBe('中途插播');
  });

  it('creates an editorial line from the current listening mood', () => {
    expect(createEditorialLine('quiet room', 'late-night gloss')).toBe(
      'A gentle frequency for the room you are in.'
    );
    expect(createEditorialLine('walking', 'warm little weirdness')).toBe(
      'A soft signal for the beautiful strange.'
    );
  });
});
