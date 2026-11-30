import { describe, expect, it } from 'vitest';
import {
  AMMO,
  BALLOON_BONUS,
  BALL_RADIUS,
  CAN_H,
  CAN_W,
  DRIFT_DELAY,
  GRAVITY,
  MAX_CHARGE_TIME,
  MAX_SPEED,
  MIN_SPEED,
  POP_STAGGER,
  PYRAMID_BASE_Y,
  PYRAMID_BONUS,
  SLING,
  arcPreviewPoints,
  canRestY,
  chargeToSpeed,
  createState,
  fire,
  isHit,
  pop,
  scoreForCan,
  step,
  type Can,
  type PopAndToppleState,
} from './game';

const random = () => 0.5;
/** Below the bottom of the booth. */
const HEIGHT_OFF = 600;

const can = (overrides: Partial<Can> = {}): Can => ({
  id: 0,
  pyramidIndex: 0,
  row: 0,
  col: 0,
  x: 200,
  y: 200,
  hasBalloon: false,
  drifting: false,
  active: true,
  ...overrides,
});

/** Places a still ball right on the can. */
const ballOn = (state: PopAndToppleState, target: Can) => {
  state.balls.push({ x: target.x, y: target.y, vx: 0, vy: 0 });
};

describe('pop and topple', () => {
  describe('createState', () => {
    it('builds 18 cans with unique ids', () => {
      const state = createState();
      expect(state.cans).toHaveLength(18);
      expect(new Set(state.cans.map((c) => c.id)).size).toBe(18);
    });

    it('stacks each pyramid 3, 2 and 1 cans high', () => {
      const { cans } = createState();
      for (const index of [0, 1, 2]) {
        const pyramid = cans.filter((c) => c.pyramidIndex === index);
        expect(pyramid.filter((c) => c.row === 0)).toHaveLength(3);
        expect(pyramid.filter((c) => c.row === 1)).toHaveLength(2);
        expect(pyramid.filter((c) => c.row === 2)).toHaveLength(1);
        for (const c of pyramid) expect(c.y).toBe(canRestY(c.row));
      }
    });

    it('ties a balloon to the top can of each pyramid only', () => {
      const balloons = createState().cans.filter((c) => c.hasBalloon);
      expect(balloons).toHaveLength(3);
      expect(balloons.every((c) => c.row === 2)).toBe(true);
    });

    it('starts with a full set of balls and no score', () => {
      const state = createState();
      expect(state.ammo).toBe(AMMO);
      expect(state.score).toBe(0);
      expect(state.phase).toBe('playing');
      expect(state.driftTimer).toBe(DRIFT_DELAY);
      expect(state.clearedPyramids).toEqual([false, false, false]);
    });
  });

  it('puts each row one can height above the last', () => {
    expect(canRestY(0)).toBe(PYRAMID_BASE_Y);
    expect(canRestY(2)).toBe(PYRAMID_BASE_Y - 2 * CAN_H);
  });

  it('scores 10, 20 and 30 for the bottom, middle and top rows', () => {
    expect(scoreForCan(can({ row: 0 }))).toBe(10);
    expect(scoreForCan(can({ row: 1 }))).toBe(20);
    expect(scoreForCan(can({ row: 2 }))).toBe(30);
  });

  describe('chargeToSpeed', () => {
    it('fires at the slowest speed with no charge', () => {
      expect(chargeToSpeed(0)).toBe(MIN_SPEED);
    });

    it('fires at the fastest speed at full charge', () => {
      expect(chargeToSpeed(MAX_CHARGE_TIME)).toBe(MAX_SPEED);
    });

    it('gets no faster for holding past full charge', () => {
      expect(chargeToSpeed(MAX_CHARGE_TIME * 2)).toBe(MAX_SPEED);
    });
  });

  describe('isHit', () => {
    const target = can();
    const reach = BALL_RADIUS + CAN_W / 2;

    it('hits when the ball is within reach of the can', () => {
      expect(isHit({ x: target.x + reach, y: target.y, vx: 0, vy: 0 }, target)).toBe(true);
    });

    it('misses when the ball is beyond reach of the can', () => {
      expect(isHit({ x: target.x + reach + 1, y: target.y, vx: 0, vy: 0 }, target)).toBe(false);
    });
  });

  describe('fire', () => {
    it('launches one ball and uses it up', () => {
      const state = createState();
      expect(fire(state, 400, 0, 0)).toBe(true);
      expect(state.balls).toHaveLength(1);
      expect(state.ammo).toBe(AMMO - 1);
    });

    it('never fires downwards, even when aimed below the sling', () => {
      const state = createState();
      fire(state, SLING.x + 100, SLING.y + 100, 0.5);
      expect(state.balls[0].vy).toBeLessThan(0);
    });

    it('cannot fire once the balls run out', () => {
      const state = createState();
      state.ammo = 0;
      expect(fire(state, 400, 0, 0)).toBe(false);
      expect(state.balls).toHaveLength(0);
    });

    it('cannot fire once the game is over', () => {
      const state = createState();
      state.phase = 'over';
      expect(fire(state, 400, 0, 0)).toBe(false);
      expect(state.balls).toHaveLength(0);
      expect(state.ammo).toBe(AMMO);
    });
  });

  describe('step', () => {
    it('moves a ball by its velocity, then pulls it down', () => {
      const state = createState();
      state.cans = [];
      state.balls = [{ x: 100, y: 200, vx: 50, vy: -100 }];
      step(state, 0.1, random);
      expect(state.balls[0].x).toBeCloseTo(105);
      expect(state.balls[0].y).toBeCloseTo(190);
      expect(state.balls[0].vy).toBeCloseTo(-100 + GRAVITY * 0.1);
    });

    it('keeps the balloon cans still before the drift delay', () => {
      const state = createState();
      step(state, DRIFT_DELAY - 0.5, random);
      expect(state.cans.some((c) => c.drifting)).toBe(false);
    });

    it('sets every balloon can drifting once the delay has passed', () => {
      const state = createState();
      step(state, DRIFT_DELAY / 2, random);
      step(state, DRIFT_DELAY / 2 + 0.01, random);
      const balloons = state.cans.filter((c) => c.hasBalloon);
      expect(balloons.every((c) => c.drifting)).toBe(true);
      expect(state.cans.filter((c) => c.drifting)).toHaveLength(3);
    });

    it('lets a drifting can escape over the top of the booth', () => {
      const state = createState();
      state.driftTimer = 0;
      const top = can({ hasBalloon: true, drifting: true, row: 2, y: -CAN_H + 1 });
      state.cans = [top];
      step(state, 0.1, random);
      expect(top.active).toBe(false);
      expect(state.score).toBe(0);
    });

    it('scores a hit on a middle can and knocks it off', () => {
      const state = createState();
      const middle = state.cans.find((c) => c.row === 1)!;
      ballOn(state, middle);
      step(state, 0, random);
      expect(state.score).toBe(20);
      expect(middle.active).toBe(false);
      expect(state.balls).toHaveLength(0);
    });

    it('adds the balloon bonus for a drifting balloon can', () => {
      const state = createState();
      const top = state.cans.find((c) => c.hasBalloon)!;
      top.drifting = true;
      ballOn(state, top);
      step(state, 0, random);
      expect(state.score).toBe(scoreForCan(top) + BALLOON_BONUS);
    });

    it('gives no balloon bonus before the can drifts', () => {
      const state = createState();
      const top = state.cans.find((c) => c.hasBalloon)!;
      ballOn(state, top);
      step(state, 0, random);
      expect(state.score).toBe(30);
    });

    it('adds the pyramid bonus once every can of a pyramid is down', () => {
      const state = createState();
      const pyramid = state.cans.filter((c) => c.pyramidIndex === 1);
      for (const c of pyramid.slice(1)) c.active = false;
      ballOn(state, pyramid[0]);
      step(state, 0, random);
      expect(state.score).toBe(scoreForCan(pyramid[0]) + PYRAMID_BONUS);
      expect(state.clearedPyramids).toEqual([false, true, false]);
    });

    it('never gives the same pyramid bonus twice', () => {
      const state = createState();
      state.clearedPyramids[0] = true;
      const pyramid = state.cans.filter((c) => c.pyramidIndex === 0);
      for (const c of pyramid.slice(1)) c.active = false;
      ballOn(state, pyramid[0]);
      step(state, 0, random);
      expect(state.score).toBe(scoreForCan(pyramid[0]));
    });

    it('drops a ball that leaves the booth without scoring', () => {
      const state = createState();
      state.balls = [{ x: 10, y: HEIGHT_OFF, vx: 0, vy: 100 }];
      step(state, 0.1, random);
      expect(state.balls).toHaveLength(0);
      expect(state.score).toBe(0);
    });

    it('ends the game when the balls run out and the last one has landed', () => {
      const state = createState();
      state.ammo = 0;
      state.balls = [{ x: 10, y: 100, vx: 0, vy: 0 }];
      step(state, 0, random);
      expect(state.phase).toBe('playing');
      state.balls = [];
      step(state, 0, random);
      expect(state.phase).toBe('over');
    });

    it('keeps playing while balls remain to fire', () => {
      const state = createState();
      step(state, 0.1, random);
      expect(state.phase).toBe('playing');
    });
  });

  describe('arcPreviewPoints', () => {
    it('starts at the sling', () => {
      const points = arcPreviewPoints(400, 0, 0.5);
      expect(points[0]).toEqual({ x: SLING.x, y: SLING.y });
    });

    it('returns at most the number of steps asked for', () => {
      expect(arcPreviewPoints(400, 0, MAX_CHARGE_TIME, 10).length).toBeLessThanOrEqual(10);
      expect(arcPreviewPoints(400, 0, MAX_CHARGE_TIME).length).toBeLessThanOrEqual(25);
    });
  });

  it('starts the parts of a pop within the stagger', () => {
    const state = createState();
    let first = true;
    const staggered = () => (first ? ((first = false), 0.9) : 0.5);
    pop(state, 100, 100, 50, true, staggered);
    const starts = [
      ...state.effects.particles,
      ...state.effects.rings,
      ...state.effects.texts,
      ...state.effects.shakes,
      ...state.effects.flashes,
    ].map((e) => -e.age);
    expect(Math.max(...starts)).toBeLessThanOrEqual(POP_STAGGER);
    expect(Math.max(...starts)).toBeGreaterThan(Math.min(...starts));
    expect(state.effects.texts[0].text).toBe('+50');
  });
});
