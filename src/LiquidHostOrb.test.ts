import { describe, expect, it } from 'vitest';
import {
  createLiquidHostOrbOutlineRadii,
  getGeneratedVideoPlayback,
  getLiquidHostOrbMotionConfig,
  normalizeLiquidHostOrbMotion,
  shouldInitializeOrbVideo,
  shouldUseSpeakingVideo
} from './LiquidHostOrb';

describe('LiquidHostOrb motion config', () => {
  it('keeps paused visible and makes speaking slightly stronger without over-warping', () => {
    const paused = getLiquidHostOrbMotionConfig('paused');
    const music = getLiquidHostOrbMotionConfig('music');
    const speaking = getLiquidHostOrbMotionConfig('speaking');

    expect(paused.baseAlpha).toBeGreaterThan(0);
    expect(paused.scaleAmplitude).toBeGreaterThan(0);
    expect(music.scaleAmplitude).toBeGreaterThan(paused.scaleAmplitude);
    expect(speaking.scaleAmplitude).toBeGreaterThan(music.scaleAmplitude);
    expect(speaking.shapeAmplitude).toBeGreaterThan(paused.shapeAmplitude);
    expect(Math.abs(speaking.shapeAmplitude - music.shapeAmplitude)).toBeLessThan(0.003);
  });

  it('maps legacy silent state to paused and derives voice level defaults', () => {
    expect(normalizeLiquidHostOrbMotion('silent')).toEqual({
      mode: 'paused',
      voiceLevel: 0
    });
    expect(normalizeLiquidHostOrbMotion('music')).toEqual({
      mode: 'music',
      voiceLevel: 0.28
    });
    expect(normalizeLiquidHostOrbMotion('speaking')).toEqual({
      mode: 'speaking',
      voiceLevel: 0.42
    });
  });

  it('keeps speaking outlines rounded without sharp local corners', () => {
    for (const time of [0, 0.7, 1.4, 2.1, 3.2]) {
      const radii = createLiquidHostOrbOutlineRadii({ mode: 'speaking', voiceLevel: 1 }, time);
      const maxAdjacentDelta = radii.reduce((maxDelta, radius, index) => {
        const next = radii[(index + 1) % radii.length];
        return Math.max(maxDelta, Math.abs(radius - next));
      }, 0);

      expect(maxAdjacentDelta).toBeLessThan(0.026);
    }
  });

  it('can disable the generated video and keep the canvas renderer only', () => {
    expect(shouldInitializeOrbVideo('hybrid')).toBe(true);
    expect(shouldInitializeOrbVideo('canvas')).toBe(false);
  });

  it('only shows the generated video while Lyra is speaking', () => {
    expect(shouldUseSpeakingVideo('paused')).toBe(false);
    expect(shouldUseSpeakingVideo('music')).toBe(false);
    expect(shouldUseSpeakingVideo('speaking')).toBe(true);
  });

  it('holds the exact video first frame as a poster until Lyra starts speaking', () => {
    expect(getGeneratedVideoPlayback('paused')).toBe('poster');
    expect(getGeneratedVideoPlayback('music')).toBe('poster');
    expect(getGeneratedVideoPlayback('speaking')).toBe('loop');
  });
});
