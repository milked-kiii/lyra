import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const styles = readFileSync(resolve(process.cwd(), 'src', 'styles.css'), 'utf8');

describe('soundfield dialogue typography', () => {
  test('uses Claude-like compact reading typography', () => {
    const dialogueRule = styles.match(/\.dialogue-line span \{([\s\S]*?)\n\}/)?.[1] ?? '';

    expect(dialogueRule).toContain('font-family: \'Cormorant Garamond\', \'Noto Serif SC\', serif;');
    expect(dialogueRule).toContain('font-size: 1rem;');
    expect(dialogueRule).toContain('line-height: 1.75;');
  });

  test('keeps the old procedural canvas hidden while the Lyra video poster is loading', () => {
    const fallbackRule = styles.match(/\.liquid-host-orb-fallback \{([\s\S]*?)\n\}/)?.[1] ?? '';

    expect(fallbackRule).toContain('opacity: 0;');
  });

  test('builds the radio backdrop from separate deep-orange atmosphere layers', () => {
    const finalNoiseFieldRule = [...styles.matchAll(/\.noise-field \{([\s\S]*?)\n\}/g)].at(-1)?.[1] ?? '';
    const finalWaveRule = [...styles.matchAll(/\.noise-wave \{([\s\S]*?)\n\}/g)].at(-1)?.[1] ?? '';

    expect(finalNoiseFieldRule).toContain('radial-gradient(ellipse at 18% 72%');
    expect(finalNoiseFieldRule).toContain('radial-gradient(ellipse at 82% 22%');
    expect(finalWaveRule).toContain('opacity: 0.2;');
  });

  test('keeps the flowing color field visible enough for its two orange tones to read', () => {
    const lavaCanvasRule = styles.match(/\.obsidian-lava-canvas \{([\s\S]*?)\n\}/)?.[1] ?? '';

    expect(lavaCanvasRule).toContain('opacity: 0.46;');
  });
});
