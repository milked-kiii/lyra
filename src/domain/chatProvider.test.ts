import { describe, expect, it } from 'vitest';
import { TRACKS } from './tracks';
import {
  buildLyraChatMessages,
  createFallbackLyraChatResult,
  normalizeLyraChatResult,
  parseLyraChatJson
} from './chatProvider';

describe('chat provider', () => {
  it('builds a companion chat prompt with mood-based recommendation rules', () => {
    const messages = buildLyraChatMessages({
      message: '这首有点压着我，想换轻一点',
      conversation: [
        { role: 'host', text: '我在。' },
        { role: 'user', text: '今天有点累。' }
      ],
      profile: {
        moodText: 'late-night gloss',
        contextText: 'quiet room'
      },
      currentTrack: TRACKS[0]
    });

    expect(messages.system).toContain('private AI radio host');
    expect(messages.system).toContain('Return valid JSON only');
    expect(messages.system).toContain('Never ask questions');
    expect(messages.user).toContain('这首有点压着我');
    expect(messages.user).toContain(TRACKS[0].title);
    expect(messages.user).toContain('feedback=not_the_vibe');
    expect(messages.user).toContain('shouldChangeTrack=true');
    expect(messages.user).toContain('must not contain question marks');
  });

  it('parses fenced model JSON into a normalized chat result', () => {
    const result = parseLyraChatJson([
      '```json',
      '{"reply":"我听见了，给你换轻一点。","moodShift":"settle","feedback":"not_the_vibe","shouldChangeTrack":true,"moodText":"想轻一点","confidence":0.82,"reason":"当前氛围偏重"}',
      '```'
    ].join('\n'));

    expect(result).toEqual({
      reply: '我听见了，给你换轻一点。',
      moodShift: 'settle',
      feedback: 'not_the_vibe',
      shouldChangeTrack: true,
      moodText: '想轻一点',
      confidence: 0.82,
      reason: '当前氛围偏重'
    });
  });

  it('does not allow like_direction to trigger a track change', () => {
    const result = normalizeLyraChatResult({
      reply: '那先沿着这里走。',
      feedback: 'like_direction',
      shouldChangeTrack: true,
      confidence: 2
    });

    expect(result.feedback).toBe('like_direction');
    expect(result.shouldChangeTrack).toBe(false);
    expect(result.confidence).toBe(1);
  });

  it('uses fallback heuristics to change music when the listener asks for freshness', () => {
    const result = createFallbackLyraChatResult('有点无聊，换点新鲜亮一点的');

    expect(result.feedback).toBe('too_familiar');
    expect(result.shouldChangeTrack).toBe(true);
    expect(result.moodText).toBe('有点无聊，换点新鲜亮一点的');
  });

  it('treats tired emotional sharing as a comfort-driven track change', () => {
    const result = createFallbackLyraChatResult('我今天好累，脑子有点放不下来');

    expect(result.feedback).toBe('not_the_vibe');
    expect(result.moodShift).toBe('settle');
    expect(result.shouldChangeTrack).toBe(true);
    expect(result.reply).toContain('辛苦了');
    expect(result.reply).not.toMatch(/[？?]|要不要|换什么/);
  });

  it('changes track for question-form requests to move on', () => {
    const result = createFallbackLyraChatResult('那下一首呢？');

    expect(result.feedback).toBe('next');
    expect(result.shouldChangeTrack).toBe(true);
  });

  it('answers generic question-form sharing without the same comfort template', () => {
    const result = createFallbackLyraChatResult('你喜欢什么歌？');

    expect(result.feedback).toBe('none');
    expect(result.shouldChangeTrack).toBe(false);
    expect(result.reply).toContain('我会偏爱');
    expect(result.reply).not.toContain('辛苦了');
  });

  it('classifies question-style prompts as direct answers in prompt text', () => {
    const messages = buildLyraChatMessages({
      message: '你知道我喜欢什么歌吗？',
      conversation: [],
      profile: {
        moodText: 'late-night gloss',
        contextText: 'coding'
      },
      currentTrack: TRACKS[0]
    });

    expect(messages.user).toContain('Message mode: question-direct');
    expect(messages.system).toContain('answer it directly');
  });

  it('passes likely next track context into the prompt for compact story reasons', () => {
    const messages = buildLyraChatMessages({
      message: '下雨天，刚运动完好累',
      conversation: [],
      profile: {
        moodText: 'quiet room',
        contextText: 'after workout'
      },
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[1]
    });

    expect(messages.user).toContain(`Likely next track: ${TRACKS[1].title} - ${TRACKS[1].artist}`);
    expect(messages.user).toContain('story-like listening image');
  });
});
