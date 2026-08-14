import { describe, expect, it } from 'vitest';
import { TRACKS } from './tracks';
import { buildHostTextMessages, loadLyraRadioHostSkill, parseHostTextJson } from './hostTextProvider';

describe('host text provider server helpers', () => {
  it('builds system and user messages for a companion-style interlude', () => {
    const messages = buildHostTextMessages({
      intent: 'transition',
      message: '你知道我喜欢什么歌吗？',
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[1],
      feedback: 'next',
      moodText: 'late-night gloss',
      contextText: 'walking home',
      hostSkillText: [
        '# Lyra Soul',
        'Lyra is restrained, sharp, warm only in small doses.',
        'Avoid saying "I recommend".'
      ].join('\n')
    });

    expect(messages.system).toContain('companion DJ');
    expect(messages.system).toContain('Lyra is restrained, sharp');
    expect(messages.system).toContain('Avoid saying "I recommend"');
    expect(messages.user).toContain(TRACKS[0].title);
    expect(messages.user).toContain(TRACKS[1].title);
    expect(messages.user).toContain('娓娓道来');
    expect(messages.user).toContain('直接用中文说');
    expect(messages.user).toContain('创作背景');
    expect(messages.user).toContain('背景故事');
    expect(messages.user).toContain('打动点');
    expect(messages.user).toContain('不要模板化');
    expect(messages.user).toContain('User message: 你知道我喜欢什么歌吗？');
    expect(messages.user).not.toContain('Chinese subtitle');
  });

  it('varies host copy instructions by intent', () => {
    const opening = buildHostTextMessages({
      intent: 'opening',
      message: '今天想听什么',
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[0],
      feedback: 'next',
      moodText: 'late-night gloss',
      contextText: 'quiet room'
    });
    const interlude = buildHostTextMessages({
      intent: 'interlude',
      message: '换一首吧',
      currentTrack: TRACKS[0],
      nextTrack: TRACKS[1],
      feedback: 'next',
      moodText: 'late-night gloss',
      contextText: 'quiet room'
    });

    expect(opening.user).toContain('station-opening');
    expect(opening.user).toContain('Host intent: opening');
    expect(interlude.user).toContain('between-songs radio interlude');
    expect(interlude.user).toContain('Host intent: interlude');
    expect(opening.user).toContain('45 到 90 秒');
    expect(interlude.user).toContain('25 到 45 秒');
  });

  it('loads the project-local Lyra radio host skill files', () => {
    const skillText = loadLyraRadioHostSkill('D:/Lyra', (filePath) => {
      if (filePath.endsWith('/soul.md')) {
        return '# Lyra Soul\nDo not explain recommendation logic\n多讲“创作背景、背景故事、打动点、声音质感、耐听的制作细节”';
      }

      if (filePath.endsWith('/prompts.md')) {
        return '# Lyra Host Prompt Templates';
      }

      if (filePath.endsWith('/rules.md')) {
        return '# Lyra Host Rules';
      }

      throw new Error(`Unexpected file path: ${filePath}`);
    });

    expect(skillText).toContain('# Lyra Soul');
    expect(skillText).toContain('# Lyra Host Prompt Templates');
    expect(skillText).toContain('# Lyra Host Rules');
    expect(skillText).toContain('Do not explain recommendation logic');
    expect(skillText).toContain('创作背景、背景故事、打动点');
  });

  it('accepts fenced or prefixed JSON from the text model', () => {
    const result = parseHostTextJson([
      '好的，给你这一段：',
      '```json',
      '{"en":"这首歌先听它的留白。","zh":"这首歌先听它的留白。"}',
      '```'
    ].join('\n'));

    expect(result.en).toBe('这首歌先听它的留白。');
    expect(result.zh).toBe('这首歌先听它的留白。');
  });
});
