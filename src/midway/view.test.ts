import { describe, expect, it } from 'vitest';
import {
  applyMatrix,
  boxThrough,
  DEFAULT_VIEW,
  easeToDefault,
  facesViewer,
  facingOnScreen,
  groundFlatten,
  inputOnPlane,
  invertMatrix,
  isDefaultView,
  leanMatrix,
  MAX_PITCH,
  MIN_PITCH,
  MIN_STAND,
  multiplyMatrix,
  planeAxis,
  standMatrix,
  standScale,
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

  it('turns all the way round, either way, and keeps going', () => {
    let view = DEFAULT_VIEW;
    for (let i = 0; i < 8; i++) view = turnView(view, Math.PI / 4, 0);
    expect(view.yaw).toBeCloseTo(0);
    view = turnView(DEFAULT_VIEW, Math.PI * 3, 0);
    expect(Math.abs(view.yaw)).toBeCloseTo(Math.PI);
    view = turnView(DEFAULT_VIEW, -Math.PI / 2 - 0.1, 0);
    expect(view.yaw).toBeCloseTo(-Math.PI / 2 - 0.1);
  });
});

describe('easeToDefault', () => {
  it('moves toward the usual view and lands exactly on it', () => {
    let view = { yaw: 1, pitch: MIN_PITCH };
    const next = easeToDefault(view, 0.5);
    expect(Math.abs(next.yaw)).toBeLessThan(1);
    expect(next.pitch).toBeGreaterThan(MIN_PITCH);
    for (let i = 0; i < 40 && !isDefaultView(view); i++) view = easeToDefault(view, 0.3);
    expect(view).toEqual(DEFAULT_VIEW);
  });

  it('turns back to the usual view from the far side', () => {
    let view = { yaw: -Math.PI, pitch: MAX_PITCH };
    for (let i = 0; i < 60 && !isDefaultView(view); i++) {
      const next = easeToDefault(view, 0.3);
      expect(Math.abs(next.yaw)).toBeLessThanOrEqual(Math.abs(view.yaw));
      view = next;
    }
    expect(view).toEqual(DEFAULT_VIEW);
  });
});

describe('standScale', () => {
  it('leaves things their usual height in the usual view', () => {
    expect(standScale(DEFAULT_VIEW.pitch)).toBeCloseTo(1);
  });

  it('makes them shorter toward straight down, but keeps them in sight', () => {
    expect(standScale(0.8)).toBeLessThan(1);
    expect(standScale(MAX_PITCH)).toBe(MIN_STAND);
    expect(MIN_STAND).toBeGreaterThan(0);
    expect(standScale(MIN_PITCH)).toBeGreaterThan(1);
  });
});

describe('standMatrix', () => {
  const foot = { x: 120, y: 80 };

  it('is the ground transform in the usual view', () => {
    const ground = viewMatrix(DEFAULT_VIEW, center, screen);
    const m = standMatrix(DEFAULT_VIEW, ground, foot);
    for (const p of [foot, { x: 90, y: 30 }])
      expect(applyMatrix(m, p)).toEqual(applyMatrix(ground, p));
  });

  it('stands things upright on their spot, from every side', () => {
    for (const yaw of [0.5, Math.PI / 2, Math.PI, -2.4]) {
      const view = { yaw, pitch: 0.7 };
      const ground = viewMatrix(view, center, screen);
      const m = standMatrix(view, ground, foot);
      const base = applyMatrix(m, foot);
      const onGround = applyMatrix(ground, foot);
      expect(base.x).toBeCloseTo(onGround.x);
      expect(base.y).toBeCloseTo(onGround.y);
      // A point straight above the foot is drawn straight above it, never upside down.
      const top = applyMatrix(m, { x: foot.x, y: foot.y - 40 });
      expect(top.x).toBeCloseTo(base.x);
      expect(top.y).toBeCloseTo(base.y - 40 * standScale(0.7));
      // Left stays left, so signs read the right way round.
      expect(applyMatrix(m, { x: foot.x - 10, y: foot.y }).x).toBeCloseTo(base.x - 10);
    }
  });
});

describe('leanMatrix', () => {
  const foot = { x: 120, y: 80 };
  const views = [
    { yaw: 0.5, pitch: 0.7 },
    { yaw: Math.PI / 2, pitch: 0.5 },
    { yaw: Math.PI, pitch: 0.3 },
    { yaw: -2.4, pitch: MAX_PITCH },
  ];

  it('changes nothing in the usual view', () => {
    const ground = viewMatrix(DEFAULT_VIEW, center, screen);
    const lean = leanMatrix(DEFAULT_VIEW, ground, foot);
    for (const p of [foot, { x: 90, y: 30 }]) {
      const q = applyMatrix(lean, p);
      expect(q.x).toBeCloseTo(p.x);
      expect(q.y).toBeCloseTo(p.y);
    }
  });

  it('lays a footprint on the turned ground, where the ground has it', () => {
    for (const view of views) {
      const ground = viewMatrix(view, center, screen);
      const stand = standMatrix(view, ground, foot);
      const lean = leanMatrix(view, ground, foot);
      for (const p of [
        foot,
        { x: foot.x + 32, y: foot.y - 16 },
        { x: foot.x - 20, y: foot.y + 9 },
      ]) {
        const drawn = applyMatrix(stand, applyMatrix(lean, p));
        const onGround = applyMatrix(ground, p);
        expect(drawn.x).toBeCloseTo(onGround.x);
        expect(drawn.y).toBeCloseTo(onGround.y);
      }
    }
  });
});

describe('facesViewer', () => {
  const lean = (view: { yaw: number; pitch: number }) => {
    const ground = viewMatrix(view, center, screen);
    return leanMatrix(view, ground, center);
  };

  it('sees the two near sides in the usual view', () => {
    const m = lean(DEFAULT_VIEW);
    expect(facesViewer(m, 0, 1)).toBe(true);
    expect(facesViewer(m, 1, 0)).toBe(true);
    expect(facesViewer(m, 0, -1)).toBe(false);
    expect(facesViewer(m, -1, 0)).toBe(false);
  });

  it('sees the far sides from round the back', () => {
    const m = lean({ yaw: Math.PI, pitch: 0.6 });
    expect(facesViewer(m, 0, -1)).toBe(true);
    expect(facesViewer(m, -1, 0)).toBe(true);
    expect(facesViewer(m, 0, 1)).toBe(false);
    expect(facesViewer(m, 1, 0)).toBe(false);
  });

  it('sees exactly two sides of a box from any angle but square on', () => {
    for (let yaw = -3; yaw <= 3; yaw += 0.37) {
      const m = lean({ yaw, pitch: 0.45 });
      const seen = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ].filter(([x, y]) => facesViewer(m, x, y));
      expect(seen).toHaveLength(2);
      // Never two opposite sides.
      expect(seen[0][0] + seen[1][0] !== 0 || seen[0][1] + seen[1][1] !== 0).toBe(true);
    }
  });
});

describe('planeAxis', () => {
  it('runs a sign down-right, as it was drawn, in the usual view', () => {
    const ground = viewMatrix(DEFAULT_VIEW, center, screen);
    const axis = planeAxis(leanMatrix(DEFAULT_VIEW, ground, center));
    expect(axis.x).toBeCloseTo(0.894, 3);
    expect(axis.y).toBeCloseTo(0.447, 3);
  });

  it('turns a sign with the ground, and keeps it reading left to right', () => {
    const view = { yaw: Math.PI, pitch: 0.5 };
    const lean = leanMatrix(view, viewMatrix(view, center, screen), center);
    const turned = planeAxis(lean);
    expect(turned.x).toBeCloseTo(-0.894, 3);
    expect(turned.y).toBeCloseTo(-0.447, 3);
    const readable = planeAxis(lean, true);
    expect(readable.x).toBeCloseTo(0.894, 3);
    expect(readable.y).toBeCloseTo(0.447, 3);
  });

  it('shows a sign edge on when it is seen end on', () => {
    // Turned a quarter, less the iso angle, the x axis points straight at the viewer.
    const yaw = Math.PI / 2 - Math.atan2(1, 1);
    const view = { yaw, pitch: 0.5 };
    const axis = planeAxis(leanMatrix(view, viewMatrix(view, center, screen), center));
    expect(Math.abs(axis.x)).toBeLessThan(1e-9);
  });
});

describe('groundFlatten', () => {
  it('leaves circles on the ground alone in the usual view', () => {
    expect(groundFlatten(DEFAULT_VIEW)).toBeCloseTo(1);
  });

  it('rounds them out toward straight down, and flattens them toward side on', () => {
    expect(groundFlatten({ yaw: 0, pitch: MAX_PITCH })).toBeGreaterThan(1);
    expect(groundFlatten({ yaw: 0, pitch: MIN_PITCH })).toBeLessThan(1);
  });
});

describe('multiplyMatrix', () => {
  it('applies the second transform, then the first', () => {
    const m = { a: 2, b: 0, c: 0, d: 3, e: 1, f: 1 };
    const n = { a: 0, b: 1, c: -1, d: 0, e: 5, f: 0 };
    const p = { x: 4, y: -2 };
    const q = applyMatrix(multiplyMatrix(m, n), p);
    const r = applyMatrix(m, applyMatrix(n, p));
    expect(q.x).toBeCloseTo(r.x);
    expect(q.y).toBeCloseTo(r.y);
  });
});

describe('boxThrough', () => {
  it('moves and scales a box', () => {
    const m = { a: 1, b: 0, c: 0, d: 0.5, e: 10, f: 4 };
    expect(boxThrough(m, { left: 0, right: 20, top: -40, bottom: 8 })).toEqual({
      left: 10,
      right: 30,
      top: -16,
      bottom: 8,
    });
  });
});

describe('facingOnScreen', () => {
  it('leaves facing alone in the usual view', () => {
    expect(facingOnScreen(DEFAULT_VIEW, true, false)).toEqual({ back: true, flipped: false });
    expect(facingOnScreen(DEFAULT_VIEW, false, true)).toEqual({ back: false, flipped: true });
  });

  it('turns walkers round when the midway is turned round', () => {
    const behind = { yaw: Math.PI, pitch: 0.5 };
    expect(facingOnScreen(behind, true, false)).toEqual({ back: false, flipped: true });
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
