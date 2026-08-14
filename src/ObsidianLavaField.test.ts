import { describe, expect, it } from 'vitest';
import { getObsidianLavaColor } from './ObsidianLavaField';

describe('ObsidianLavaField palette', () => {
  it('uses copper as the flow base and amber as a distinct highlight', () => {
    const copper = getObsidianLavaColor(0.8, 0);
    const amber = getObsidianLavaColor(0.8, 1);

    expect(amber[0]).toBeGreaterThan(copper[0]);
    expect(amber[1]).toBeGreaterThan(copper[1] + 80);
    expect(amber[2]).toBeGreaterThan(copper[2] + 30);
  });
});
