import { describe, expect, it } from 'vitest';
import { MAX_VZ } from './game';
import {
  BELL_DECAY,
  CHIME_BASE,
  ROLL_MAX_GAIN,
  bellPartials,
  chimeFrequency,
  createSfx,
  rollGain,
} from './sfx';

describe('chimeFrequency', () => {
  it('starts at CHIME_BASE for a 10', () => {
    expect(chimeFrequency(10)).toBe(CHIME_BASE);
  });

  it('rises with the points, a 100 an octave up', () => {
    const pitches = [10, 20, 30, 40, 50, 100].map(chimeFrequency);
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).toBeGreaterThan(pitches[i - 1]);
    expect(chimeFrequency(100)).toBeCloseTo(2 * CHIME_BASE);
  });

  it('falls back to CHIME_BASE for other values', () => {
    expect(chimeFrequency(0)).toBe(CHIME_BASE);
  });
});

describe('bellPartials', () => {
  it('has one partial per ratio', () => {
    const partials = bellPartials(100);
    expect(partials.map((p) => p.frequency)).toEqual(
      [1, 2, 2.76, 5.4, 8.9].map((r) => expect.closeTo(100 * r)),
    );
  });

  it('fades the higher partials faster and quieter', () => {
    const partials = bellPartials(100);
    expect(partials[0]).toMatchObject({ gain: 1, decay: BELL_DECAY });
    for (let i = 1; i < partials.length; i++) {
      expect(partials[i].gain).toBeLessThan(partials[i - 1].gain);
      expect(partials[i].decay).toBeLessThan(partials[i - 1].decay);
    }
  });
});

describe('rollGain', () => {
  it('scales with speed up to ROLL_MAX_GAIN', () => {
    expect(rollGain(0, 400)).toBe(0);
    expect(rollGain(-50, 400)).toBe(0);
    expect(rollGain(400, 400)).toBe(ROLL_MAX_GAIN);
    expect(rollGain(800, 400)).toBe(ROLL_MAX_GAIN);
    expect(rollGain(200, 400)).toBe(ROLL_MAX_GAIN / 2);
  });
});

describe('createSfx', () => {
  it('does nothing safely without an AudioContext', () => {
    const sfx = createSfx(MAX_VZ);
    expect(() => {
      sfx.unlock();
      sfx.play({ type: 'land', points: 50, hot: true });
      sfx.roll(200);
      sfx.close();
    }).not.toThrow();
    const muted = sfx.muted;
    expect(sfx.toggleMute()).toBe(!muted);
    expect(sfx.toggleMute()).toBe(muted);
  });
});
