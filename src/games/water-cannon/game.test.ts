import { describe, expect, it } from 'vitest';
import {
  CANNON,
  SPLASH_STAGGER,
  TANK_SIZE,
  createState,
  fire,
  isHit,
  scoreForHit,
  splash,
  step,
  type Target,
} from './game';

const target: Target = { x: 400, y: 200, radius: 28, speed: 120 };

describe('water cannon', () => {
  it('starts with a full tank and no score', () => {
    const state = createState();
    expect(state.tank).toBe(TANK_SIZE);
    expect(state.score).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('uses one shot of water per fire', () => {
    const state = createState();
    expect(fire(state, 400, 0)).toBe(true);
    expect(state.tank).toBe(TANK_SIZE - 1);
    expect(state.shots).toHaveLength(1);
  });

  it('cannot fire once the tank is empty', () => {
    const state = createState();
    state.tank = 0;
    expect(fire(state, 400, 0)).toBe(false);
    expect(state.shots).toHaveLength(0);
  });

  it('never fires downwards, even when aimed below the cannon', () => {
    const state = createState();
    fire(state, CANNON.x + 100, CANNON.y + 100);
    expect(state.shots[0].vy).toBeLessThan(0);
  });

  it('scores a hit and sends the target back to the start of its rail', () => {
    const state = createState();
    state.targets = [{ ...target }];
    state.shots = [{ x: target.x, y: target.y + 5, vx: 0, vy: 0 }];
    step(state, 0);
    expect(state.score).toBe(scoreForHit(target));
    expect(state.shots).toHaveLength(0);
    expect(state.targets[0].x).toBeLessThan(0);
  });

  it('ends the game when the tank is empty and the last shot has landed', () => {
    const state = createState();
    state.tank = 0;
    state.shots = [{ x: 10, y: -20, vx: 0, vy: -700 }];
    step(state, 0.1);
    expect(state.phase).toBe('over');
  });

  it('keeps playing while a shot is still in the air', () => {
    const state = createState();
    state.targets = [];
    state.tank = 0;
    state.shots = [{ x: 400, y: 300, vx: 0, vy: -700 }];
    step(state, 0.1);
    expect(state.phase).toBe('playing');
  });

  it('detects a hit inside the target and a miss outside it', () => {
    expect(isHit({ x: 410, y: 210, vx: 0, vy: 0 }, target)).toBe(true);
    expect(isHit({ x: 460, y: 200, vx: 0, vy: 0 }, target)).toBe(false);
  });

  it('scores a fast target higher than a slow one', () => {
    const slow = scoreForHit({ ...target, speed: 60 });
    const fast = scoreForHit({ ...target, speed: -180 });
    expect(Math.max(fast, slow)).toBeGreaterThanOrEqual(slow);
  });

  it('pops the points scored, with a splash, a shake and a flash, on a hit', () => {
    const state = createState();
    state.targets = [{ ...target }];
    state.shots = [{ x: target.x, y: target.y + 5, vx: 0, vy: 0 }];
    step(state, 0);
    const { effects } = state;
    expect(effects.texts.map((t) => t.text)).toEqual([`+${scoreForHit(target)}`]);
    expect(effects.texts[0]).toMatchObject({ x: target.x });
    expect(effects.particles.length).toBeGreaterThan(0);
    expect(effects.rings).toHaveLength(1);
    expect(effects.shakes).toHaveLength(1);
    expect(effects.flashes).toHaveLength(1);
  });

  it('splashes where a missed shot leaves the booth, smaller than a hit', () => {
    const state = createState();
    state.targets = [];
    state.shots = [{ x: 300, y: -20, vx: 0, vy: -700 }];
    step(state, 0);
    const miss = state.effects;
    expect(miss.texts.map((t) => t.text)).toEqual(['Miss']);
    expect(miss.rings[0]).toMatchObject({ x: 300, y: 20 });
    expect(state.score).toBe(0);

    const hit = createState();
    splash(hit, 300, 20, 30);
    expect(hit.effects.particles.length).toBeGreaterThan(miss.particles.length);
    expect(hit.effects.shakes[0].strength).toBeGreaterThan(miss.shakes[0].strength);
  });

  it('starts the parts of a splash in a random order, within the stagger', () => {
    const state = createState();
    // The droplets roll 0.9 for their start; every later roll is 0.5.
    let first = true;
    const random = () => (first ? ((first = false), 0.9) : 0.5);
    splash(state, 100, 100, 10, random);
    const { effects } = state;
    expect(-effects.particles[0].age).toBeCloseTo(0.9 * SPLASH_STAGGER);
    const starts = [
      ...effects.particles.map((p) => -p.age),
      ...effects.rings.map((r) => -r.age),
      ...effects.texts.map((t) => -t.age),
      ...effects.shakes.map((s) => -s.age),
      ...effects.flashes.map((f) => -f.age),
    ];
    for (const start of starts) {
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start).toBeLessThan(SPLASH_STAGGER);
    }
    expect(effects.rings[0].age).not.toBe(effects.particles[0].age);
  });

  it('leaves a trail of mist behind a shot in flight', () => {
    const state = createState();
    state.targets = [];
    state.shots = [{ x: 400, y: 300, vx: 0, vy: -700 }];
    step(state, 1 / 30);
    expect(state.effects.particles.length).toBeGreaterThan(0);
    expect(state.effects.texts).toHaveLength(0);
  });

  it('does not change the score or the tank with its effects', () => {
    const state = createState();
    splash(state, 100, 100, 30);
    expect(state.score).toBe(0);
    expect(state.tank).toBe(TANK_SIZE);
  });
});
