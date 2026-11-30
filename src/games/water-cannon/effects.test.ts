import { describe, expect, it } from 'vitest';
import {
  addBurst,
  addFloatingText,
  addShake,
  addTrail,
  createEffects,
  isIdle,
  shakeOffset,
  stepEffects,
} from './effects';

/** A repeatable stand-in for Math.random. */
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe('effects', () => {
  it('bursts the asked number of droplets in the given colours', () => {
    const effects = createEffects();
    addBurst(
      effects,
      { x: 100, y: 100, count: 12, speed: 300, colors: ['blue', 'white'] },
      seeded(),
    );
    expect(effects.particles).toHaveLength(12);
    for (const p of effects.particles) expect(['blue', 'white']).toContain(p.color);
  });

  it('spreads a burst outwards and lets gravity pull it down', () => {
    const effects = createEffects();
    addBurst(effects, { x: 100, y: 100, count: 20, speed: 300, colors: ['blue'] }, seeded());
    const before = effects.particles.map((p) => p.vy);
    stepEffects(effects, 0.1);
    const spread = effects.particles.map((p) => Math.hypot(p.x - 100, p.y - 100));
    expect(Math.min(...spread)).toBeGreaterThan(0);
    effects.particles.forEach((p, i) => expect(p.vy).toBeGreaterThan(before[i]));
  });

  it('holds a delayed effect still until its delay has passed', () => {
    const effects = createEffects();
    addBurst(
      effects,
      { x: 50, y: 50, count: 1, speed: 300, colors: ['blue'], delay: 0.2 },
      seeded(),
    );
    stepEffects(effects, 0.1);
    expect(effects.particles[0]).toMatchObject({ x: 50, y: 50 });
    stepEffects(effects, 0.2);
    expect(effects.particles[0].x).not.toBe(50);
  });

  it('removes every effect once its life is over', () => {
    const effects = createEffects();
    const random = seeded();
    addBurst(effects, { x: 0, y: 0, count: 5, speed: 100, colors: ['blue'], life: 0.5 }, random);
    addTrail(effects, { x: 0, y: 0, vx: 0, vy: -700, count: 3, colors: ['blue'] }, random);
    addFloatingText(effects, { x: 0, y: 0, text: '+10', color: 'gold', life: 0.5, delay: 0.1 });
    addShake(effects, { strength: 8, life: 0.3 });
    expect(isIdle(effects)).toBe(false);
    stepEffects(effects, 0.5);
    expect(effects.texts).toHaveLength(1);
    stepEffects(effects, 0.2);
    expect(isIdle(effects)).toBe(true);
  });

  it('shakes harder at the start and not at all once the shake ends', () => {
    const effects = createEffects();
    addShake(effects, { strength: 10, life: 0.4 });
    expect(shakeOffset(effects)).toEqual({ x: 0, y: 10 });
    stepEffects(effects, 0.3);
    const late = shakeOffset(effects);
    expect(Math.hypot(late.x, late.y)).toBeLessThanOrEqual(10 * 0.25 * Math.SQRT2);
    stepEffects(effects, 0.2);
    expect(shakeOffset(effects)).toEqual({ x: 0, y: 0 });
  });

  it('does not shake while a shake is still waiting to start', () => {
    const effects = createEffects();
    addShake(effects, { strength: 10, delay: 0.1 });
    expect(shakeOffset(effects)).toEqual({ x: 0, y: 0 });
  });
});
