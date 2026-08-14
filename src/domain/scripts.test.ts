import { describe, expect, it } from 'vitest';
import { createHostScript } from './scripts';
import { TRACKS } from './tracks';

describe('host script persona', () => {
  it('creates Chinese spoken lines in legacy host fields with the Lyra soul metadata', () => {
    const script = createHostScript(TRACKS[0]);

    expect(script.persona).toBe('lyra');
    expect(script.voice).toBe('restrained-clever');
    expect(script.en).toMatch(/[\u4e00-\u9fa5]/);
    expect(script.zh).toMatch(/[\u4e00-\u9fa5]/);
    expect(script.en).toBe(script.zh);
  });

  it('avoids mechanical recommendation wording in public copy', () => {
    const scripts = [
      createHostScript(TRACKS[0]),
      createHostScript(TRACKS[1], 'too_familiar'),
      createHostScript(TRACKS[2], 'not_the_vibe'),
      createHostScript(TRACKS[3], 'next')
    ];

    for (const script of scripts) {
      expect(script.en.toLowerCase()).not.toMatch(/because|recommend|algorithm|similar to|no drama|we move/);
      expect(script.zh).not.toMatch(/因为|推荐|算法|相似/);
    }
  });

  it('keeps local fallback copy away from fixed tuning metaphors', () => {
    const scripts = [
      createHostScript(TRACKS[0]),
      createHostScript(TRACKS[1], 'too_familiar'),
      createHostScript(TRACKS[2], 'not_the_vibe'),
      createHostScript(TRACKS[3], 'next')
    ];

    for (const script of scripts) {
      expect(script.zh).not.toMatch(/入口|频道|调频|门推开|房间/);
      expect(script.zh).toMatch(/声音|旋律|停顿|细节|打动|人声|节奏|留白/);
    }
  });

  it('uses stable intents for feedback-specific lines', () => {
    expect(createHostScript(TRACKS[0], 'more_novel').intent).toBe('novelty-push');
    expect(createHostScript(TRACKS[0], 'too_familiar').intent).toBe('novelty-push');
    expect(createHostScript(TRACKS[0], 'not_the_vibe').intent).toBe('route-correction');
    expect(createHostScript(TRACKS[0], 'next').intent).toBe('skip-recovery');
    expect(createHostScript(TRACKS[0], 'like_direction').intent).toBe('lane-affirmation');
  });
});
