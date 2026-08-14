import { describe, expect, it } from 'vitest';
import { TRACKS } from './tracks';
import {
  buildHostTextPrompt,
  extractTextCompletion,
  parseHostTextJson,
  textToXiaomiChatRequest
} from './hostTextProvider';

describe('host text provider', () => {
  it('builds a Xiaomi MiMo-compatible chat request for bilingual host copy', () => {
    const request = textToXiaomiChatRequest({
      system: 'You are Lyra.',
      user: 'Write one line.',
      model: 'mimo-v2.5'
    });

    expect(request.provider).toBe('mimo-text');
    expect(request.baseUrl).toBe('https://platform.xiaomimimo.com/v1');
    expect(request.path).toBe('/chat/completions');
    expect(request.body.model).toBe('mimo-v2.5');
    expect(request.body.messages).toEqual([
      { role: 'system', content: 'You are Lyra.' },
      { role: 'user', content: 'Write one line.' }
    ]);
  });

  it('builds a host prompt that asks for spoken Chinese host copy', () => {
    const prompt = buildHostTextPrompt({
      message: '你知道我喜欢什么歌吗？',
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[1],
      feedback: 'more_novel',
      moodText: 'late-night gloss',
      contextText: 'coding at 1am'
    });

    expect(prompt).toContain('中文主持词');
    expect(prompt).toContain('直接用中文说');
    expect(prompt).not.toContain('English line');
    expect(prompt).not.toContain('Chinese subtitle');
    expect(prompt).toContain(TRACKS[0].title);
    expect(prompt).toContain(TRACKS[1].title);
    expect(prompt.toLowerCase()).toContain('more_novel');
    expect(prompt).toContain('你知道我喜欢什么歌吗？');
  });

  it('marks question-style host input so answers stay direct', () => {
    const prompt = buildHostTextPrompt({
      message: '你知道我喜欢什么歌吗？',
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[1],
      feedback: 'next',
      moodText: '你知道我喜欢什么歌吗',
      contextText: 'coding'
    });

    expect(prompt).toContain('你知道我喜欢什么歌吗？');
  });

  it('extracts assistant text from a compatible chat completion payload', () => {
    const text = extractTextCompletion({
      choices: [
        {
          message: {
            role: 'assistant',
            content: '{"en":"Keep the lights low.","zh":"把灯光压低一点。"}'
          }
        }
      ]
    });

    expect(text).toBe('{"en":"Keep the lights low.","zh":"把灯光压低一点。"}');
  });

  it('parses bilingual host text JSON', () => {
    const parsed = parseHostTextJson('{"en":"灯先别开太亮，这首歌要慢慢听。","zh":"灯先别开太亮，这首歌要慢慢听。"}');

    expect(parsed).toEqual({
      en: '灯先别开太亮，这首歌要慢慢听。',
      zh: '灯先别开太亮，这首歌要慢慢听。'
    });
  });
});
