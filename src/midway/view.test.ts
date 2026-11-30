import { describe, expect, it } from 'vitest';
import {
  applyMatrix,
  DEFAULT_VIEW,
  easeToDefault,
  inputOnPlane,
  invertMatrix,
  isDefaultView,
  MAX_PITCH,
  MAX_YAW,
  MIN_PITCH,
  turnView,
  viewMatrix,
} from './view';
import { inputDirection, toScreen } from './world';

const center = { x: 100, y: 50 };
const screen = { x: 300, y: 200 };

describe('turnView', () => {
  it('turns and tilts the plane', () => {
    const view = turnView(DEFAULT_VIEW, 0.3, 0.2);
    expect(view.yaw).toBeCloseTo(0.3);
    expect(view.pitch).toBeCloseTo(0.7);
  });

  it('tilts no further than top-down, and never below side-on', () => {
    expect(turnView(DEFAULT_VIEW, 0, 5).pitch).toBe(MAX_PITCH);
    expect(turnView(DEFAULT_VIEW, 0, -5).pitch).toBe(MIN_PITCH);
    expect(MIN_PITCH).toBeGreaterThan(0);
  });

  it('turns no further than MAX_YAW either way, so signs never read upside down', () => {
    expect(turnView(DEFAULT_VIEW, 10, 0).yaw).toBe(MAX_YAW);
    expect(turnView(DEFAULT_VIEW, -10, 0).yaw).toBe(-MAX_YAW);
    expect(MAX_YAW).toBeLessThan(Math.PI / 2);
  });
});

describe('easeToDefault', () => {
  it('moves toward the usual view and lands exactly on it', () => {
    let view = { yaw: MAX_YAW, pitch: MIN_PITCH };
    const next = easeToDefault(view, 0.5);
    expect(Math.abs(next.yaw)).toBeLessThan(MAX_YAW);
    expect(next.pitch).toBeGreaterThan(MIN_PITCH);
    for (let i = 0; i < 40 && !isDefaultView(view); i++) view = easeToDefault(view, 0.3);
    expect(view).toEqual(DEFAULT_VIEW);
  });
});

describe('viewMatrix', () => {
  it('is plain translation in the usual view', () => {
    const m = viewMatrix(DEFAULT_VIEW, center, screen);
    expect(applyMatrix(m, { x: 110, y: 70 })).toEqual({ x: 310, y: 220 });
  });

  it('keeps the centre on screen however the plane is turned', () => {
    const m = viewMatrix({ yaw: 0.7, pitch: 0.3 }, center, screen);
    const p = applyMatrix(m, center);
    expect(p.x).toBeCloseTo(screen.x);
    expect(p.y).toBeCloseTo(screen.y);
  });

  it('shows the ground as a square from the top, and flatter from the side', () => {
    const corner = (pitch: number) => {
      const m = viewMatrix({ yaw: 0, pitch }, center, screen);
      const right = applyMatrix(m, {
        x: center.x + toScreen(1, 0).x,
        y: center.y + toScreen(1, 0).y,
      });
      return { w: right.x - screen.x, h: right.y - screen.y };
    };
    const top = corner(MAX_PITCH);
    expect(top.h).toBeCloseTo(top.w);
    expect(corner(MIN_PITCH).h).toBeLessThan(corner(DEFAULT_VIEW.pitch).h);
    expect(corner(MIN_PITCH).h).toBeGreaterThan(0);
  });

  it('can be undone, to find what was clicked', () => {
    const m = viewMatrix({ yaw: -0.9, pitch: 0.8 }, center, screen);
    const back = applyMatrix(invertMatrix(m), applyMatrix(m, { x: 42, y: -17 }));
    expect(back.x).toBeCloseTo(42);
    expect(back.y).toBeCloseTo(-17);
  });
});

describe('inputOnPlane', () => {
  it('leaves input alone in the usual view', () => {
    expect(inputOnPlane(DEFAULT_VIEW, 1, -1)).toEqual({ x: 1, y: -1 });
  });

  it('walks up the screen when up is pressed, however the plane is turned', () => {
    for (const view of [
      { yaw: 0.8, pitch: 0.5 },
      { yaw: -1, pitch: 0.25 },
      { yaw: 0.4, pitch: 1 },
    ]) {
      const input = inputOnPlane(view, 0, -1);
      const step = inputDirection(input.x, input.y);
      const m = viewMatrix(view, center, screen);
      const from = applyMatrix(m, toScreen(0, 0));
      const to = applyMatrix(m, toScreen(step.x, step.y));
      expect(to.x - from.x).toBeCloseTo(0);
      expect(to.y - from.y).toBeLessThan(0);
    }
  });
});
