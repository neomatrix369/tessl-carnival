import { describe, expect, it } from 'vitest';
import {
  BACK_RESTITUTION,
  BACK_Z,
  BALLS,
  BALL_R,
  BALL_START_Z,
  BELL_BONUS,
  BELL_SCORE,
  BOARD_TILT,
  BOARD_Z,
  CAMERA_RIDE,
  CAM_DIST,
  CAM_H,
  HORIZON_Y,
  HOT_CHOICES,
  HOT_INTERVAL,
  HOT_MULTIPLIER,
  LANE_FRICTION,
  LANE_HALF,
  LIT_TIME,
  MAX_VX,
  MAX_VZ,
  MIN_VZ,
  MUTE_BUTTON,
  NEAR_DEPTH,
  POCKETS,
  RAIL_RESTITUTION,
  RAMP_H,
  RAMP_LEN,
  RAMP_LIFT,
  RAMP_MIN_SPEED,
  RAMP_Z,
  RINGS,
  RING_V,
  SUBSTEP,
  boardLocal,
  boardPoint,
  cameraTarget,
  createState,
  flickToVelocity,
  isMuteButton,
  laneXFromScreen,
  pickHot,
  project,
  ringAt,
  roll,
  scoreLanding,
  simulateRoll,
  step,
  surfaceY,
  tierFor,
  towerHeight,
  type Ball,
  type RollAndRingState,
} from './game';

const random = () => 0.5;
const WIDTH = 800;

const ball = (overrides: Partial<Ball> = {}): Ball => ({
  x: 0,
  y: 0,
  z: BALL_START_Z,
  vx: 0,
  vy: 0,
  vz: 200,
  airborne: false,
  spin: 0,
  ...overrides,
});

/** A state whose hot ring is `hot`. */
const stateWithHot = (hot: number): RollAndRingState => {
  const state = createState({ random });
  state.hot = hot;
  return state;
};

describe('project', () => {
  it('puts a point at camera height on the horizon at any z', () => {
    for (const z of [0, 100, 400]) expect(project(5, CAM_H, z, 0)!.sy).toBe(HORIZON_Y);
  });

  it('puts the centre line at the middle of the canvas', () => {
    expect(project(0, 10, 200, 0)!.sx).toBe(WIDTH / 2);
  });

  it('halves the scale when the depth doubles', () => {
    const a = project(0, 0, 100 - CAM_DIST, 0)!;
    const b = project(0, 0, 200 - CAM_DIST, 0)!;
    expect(b.scale).toBeCloseTo(a.scale / 2);
  });

  it('returns null behind the camera', () => {
    expect(project(0, 0, NEAR_DEPTH - CAM_DIST - 1, 0)).toBeNull();
    expect(project(0, 0, 100, 100 + CAM_DIST)).toBeNull();
  });

  it('makes the board bigger when the camera rides in', () => {
    const p = boardPoint(0, RING_V);
    expect(project(p.x, p.y, p.z, 190)!.scale).toBeGreaterThan(project(p.x, p.y, p.z, 0)!.scale);
  });
});

describe('surfaceY', () => {
  it('follows the lane, the lip, the well and the board', () => {
    expect(surfaceY(100)).toBe(0);
    expect(surfaceY(RAMP_Z - RAMP_LEN / 2)).toBeCloseTo(RAMP_H / 2);
    expect(surfaceY((RAMP_Z + BOARD_Z) / 2)).toBe(0);
    expect(surfaceY(BOARD_Z + 10)).toBeCloseTo(Math.tan(BOARD_TILT) * 10);
  });

  it('stays at the back wall height past it', () => {
    expect(surfaceY(BACK_Z + 50)).toBe(surfaceY(BACK_Z));
  });
});

describe('boardLocal and boardPoint', () => {
  it('undo each other', () => {
    const p = boardPoint(12, 34);
    const { u, v } = boardLocal(p.x, p.z);
    expect(u).toBeCloseTo(12);
    expect(v).toBeCloseTo(34);
  });
});

describe('ringAt', () => {
  it('scores each ring just inside its radius', () => {
    expect(ringAt(0, RING_V)).toBe(50);
    for (const ring of RINGS) expect(ringAt(0, RING_V - ring.radius + 0.1)).toBe(ring.points);
  });

  it('checks the pockets first', () => {
    for (const p of POCKETS) expect(ringAt(p.u, p.v)).toBe(100);
  });

  it('gives 0 in a bottom corner of the board', () => {
    expect(ringAt(LANE_HALF, 5)).toBe(0);
  });
});

describe('laneXFromScreen', () => {
  it('maps the press to the lane and clamps it', () => {
    expect(laneXFromScreen(WIDTH / 2)).toBe(0);
    expect(laneXFromScreen(580)).toBeCloseTo(21, 1);
    expect(laneXFromScreen(0)).toBe(-LANE_HALF);
    expect(laneXFromScreen(WIDTH)).toBe(LANE_HALF);
  });
});

describe('flickToVelocity', () => {
  const s = (x: number, y: number, t: number) => ({ x, y, t });

  it('turns a straight flick up into vz', () => {
    expect(flickToVelocity([s(400, 450, 0), s(400, 410, 20)])).toEqual({ vx: 0, vz: 300 });
  });

  it('clamps the speeds', () => {
    expect(flickToVelocity([s(400, 450, 0), s(400, 350, 10)])!.vz).toBe(MAX_VZ);
    expect(flickToVelocity([s(400, 450, 0), s(400, 430, 100)])!.vz).toBe(MIN_VZ);
    expect(flickToVelocity([s(400, 450, 0), s(600, 400, 20)])!.vx).toBe(MAX_VX);
    expect(flickToVelocity([s(400, 450, 0), s(200, 400, 20)])!.vx).toBe(-MAX_VX);
  });

  it('only counts the last FLICK_WINDOW_MS', () => {
    expect(flickToVelocity([s(400, 480, 0), s(400, 460, 200), s(400, 420, 220)])!.vz).toBe(300);
  });

  it('ignores drags that are not an upward flick', () => {
    expect(flickToVelocity([s(400, 400, 0), s(400, 450, 20)])).toBeNull();
    expect(flickToVelocity([s(400, 400, 0), s(400, 395, 20)])).toBeNull();
    expect(flickToVelocity([s(400, 400, 0)])).toBeNull();
  });
});

describe('createState', () => {
  it('starts a fresh round', () => {
    const state = createState({ random });
    expect(state.ballsLeft).toBe(BALLS);
    expect(state.score).toBe(0);
    expect(state.phase).toBe('playing');
    expect(state.ball).toBeNull();
    expect(HOT_CHOICES).toContain(state.hot);
  });
});

describe('pickHot', () => {
  it('never picks the same ring twice in a row', () => {
    for (const previous of HOT_CHOICES) {
      for (let r = 0; r < 1; r += 0.05) {
        const next = pickHot(previous, () => r);
        expect(next).not.toBe(previous);
        expect(HOT_CHOICES).toContain(next);
      }
    }
  });
});

describe('roll', () => {
  it('puts a ball on the lane', () => {
    const state = createState({ random });
    expect(roll(state, 0, 0, 200)).toBe(true);
    expect(state.ball!.z).toBe(BALL_START_Z);
    expect(state.ballsLeft).toBe(BALLS - 1);
  });

  it('allows one ball at a time', () => {
    const state = createState({ random });
    roll(state, 0, 0, 200);
    const before = JSON.stringify(state);
    expect(roll(state, 5, 0, 300)).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('clamps the start and the speeds', () => {
    const state = createState({ random });
    roll(state, 100, 500, 1000);
    expect(state.ball).toMatchObject({ x: LANE_HALF, vx: MAX_VX, vz: MAX_VZ });
    state.ball = null;
    roll(state, -100, -500, 10);
    expect(state.ball).toMatchObject({ x: -LANE_HALF, vx: -MAX_VX, vz: MIN_VZ });
  });

  it('refuses when the round is over or out of balls', () => {
    const over = createState({ random });
    over.phase = 'over';
    expect(roll(over, 0, 0, 200)).toBe(false);
    const empty = createState({ random });
    empty.ballsLeft = 0;
    expect(roll(empty, 0, 0, 200)).toBe(false);
  });
});

describe('step', () => {
  it('slows a rolling ball by friction', () => {
    const state = createState({ random });
    state.ball = ball({ vz: 200 });
    step(state, SUBSTEP, random);
    expect(state.ball!.vz).toBeCloseTo(200 - LANE_FRICTION * SUBSTEP);
  });

  it('bounces off a side rail', () => {
    const state = createState({ random });
    state.ball = ball({ x: LANE_HALF - 0.01, vx: 40 });
    step(state, SUBSTEP, random);
    expect(state.ball!.x).toBe(LANE_HALF);
    expect(state.ball!.vx).toBeCloseTo(-40 * RAIL_RESTITUTION);
    expect(state.events).toContainEqual({ type: 'rail' });
  });

  it('hops the lip above RAMP_MIN_SPEED', () => {
    const state = createState({ random });
    state.ball = ball({ z: RAMP_Z - 0.1, vz: 200 });
    step(state, SUBSTEP, random);
    const vz = 200 - LANE_FRICTION * SUBSTEP;
    expect(state.ball!.airborne).toBe(true);
    expect(state.ball!.vy).toBeCloseTo(vz * RAMP_LIFT);
    expect(state.events).toContainEqual({ type: 'hop' });
  });

  it('calls a slow ball at the lip too soft', () => {
    const state = createState({ random });
    state.ball = ball({ z: RAMP_Z - 0.1, vz: RAMP_MIN_SPEED - 10 });
    step(state, SUBSTEP, random);
    expect(state.events).toContainEqual({ type: 'gutter', reason: 'soft' });
    expect(state.ball).toBeNull();
  });

  it('bounces off the back wall', () => {
    const state = createState({ random });
    state.ball = ball({ z: BACK_Z - BALL_R - 0.1, y: 100, vy: 0, vz: 300, airborne: true });
    step(state, SUBSTEP, random);
    expect(state.ball!.z).toBe(BACK_Z - BALL_R);
    expect(state.ball!.vz).toBeCloseTo(-300 * BACK_RESTITUTION);
    expect(state.events).toContainEqual({ type: 'rail' });
  });

  it('changes the hot ring every HOT_INTERVAL', () => {
    const state = createState({ random });
    const before = state.hot;
    step(state, HOT_INTERVAL, random);
    expect(state.hot).not.toBe(before);
    expect(state.hotTimer).toBeGreaterThan(0);
    expect(state.hotTimer).toBeLessThanOrEqual(HOT_INTERVAL);
  });

  it('ends the round once, when the last ball resolves', () => {
    const state = createState({ random });
    state.ballsLeft = 1;
    roll(state, 0, 0, 150);
    step(state, 1 / 60, random);
    expect(state.phase).toBe('playing');
    for (let i = 0; i < 600 && state.ball; i++) step(state, 1 / 60, random);
    expect(state.phase).toBe('over');
    step(state, 1 / 60, random);
    expect(state.events.filter((e) => e.type === 'over')).toHaveLength(1);
  });

  it('eases the camera towards its target without passing it', () => {
    const state = createState({ random });
    state.ball = ball({ z: 300 });
    step(state, 1 / 60, random);
    expect(state.camZ).toBeGreaterThan(0);
    expect(state.camZ).toBeLessThan(cameraTarget(state));
  });
});

describe('scoreLanding', () => {
  it('adds a plain ring', () => {
    const state = stateWithHot(50);
    scoreLanding(state, 30, random);
    expect(state.score).toBe(30);
    expect(state.lit[HOT_CHOICES.indexOf(30)]).toBe(LIT_TIME);
    expect(state.events).toEqual([{ type: 'land', points: 30, hot: false }]);
  });

  it('doubles the hot ring', () => {
    const state = stateWithHot(30);
    scoreLanding(state, 30, random);
    expect(state.score).toBe(30 * HOT_MULTIPLIER);
    expect(state.events).toEqual([{ type: 'land', points: 30, hot: true }]);
  });

  it('rings the bell when the score crosses BELL_SCORE', () => {
    const state = stateWithHot(10);
    state.score = BELL_SCORE - 50;
    scoreLanding(state, 50, random);
    expect(state.score).toBe(BELL_SCORE + BELL_BONUS);
    expect(state.bellRung).toBe(true);
    expect(state.events.map((e) => e.type)).toEqual(['land', 'bell']);
  });

  it('rings the bell only once a round', () => {
    const state = stateWithHot(10);
    state.score = BELL_SCORE - 50;
    scoreLanding(state, 50, random);
    scoreLanding(state, 50, random);
    expect(state.score).toBe(BELL_SCORE + BELL_BONUS + 50);
    expect(state.events.filter((e) => e.type === 'bell')).toHaveLength(1);
  });

  it('adds no shake with reduced motion', () => {
    const state = createState({ random, reducedMotion: true });
    state.score = BELL_SCORE - 100;
    scoreLanding(state, 100, random);
    expect(state.bellRung).toBe(true);
    expect(state.effects.shakes).toHaveLength(0);
  });
});

describe('simulateRoll', () => {
  it.each([
    [0, 0, 150, 0],
    [0, 0, 175, 0],
    [0, 0, 195, 10],
    [0, 0, 240, 20],
    [0, 0, 260, 30],
    [0, 0, 282, 40],
    [0, 0, 300, 50],
    [0, 0, 325, 30],
    [0, 0, 345, 10],
    [0, 0, 380, 20],
    [21, 0, 340, 100],
    [-21, 0, 340, 100],
    [10, 0, 300, 40],
    [0, 50, 300, 50],
    [0, -50, 300, 50],
    [26, 0, 195, 0],
    [-26, 0, 195, 0],
  ])('startX %d, vx %d, vz %d lands in %d', (startX, vx, vz, ring) => {
    expect(simulateRoll(startX, vx, vz)).toBe(ring);
  });

  it.each([
    [0, 0, 150, ['gutter']],
    [0, 0, 300, ['hop', 'land']],
    [0, 0, 380, ['hop', 'rail', 'land']],
    [0, 50, 300, ['rail', 'hop', 'land']],
    [26, 0, 195, ['hop', 'gutter']],
  ])('startX %d, vx %d, vz %d has events %j', (startX, vx, vz, types) => {
    const state = createState({ random });
    roll(state, startX, vx, vz);
    for (let i = 0; i < 600 && state.ball; i++) step(state, 1 / 60, random);
    expect(state.events.map((e) => e.type)).toEqual(types);
  });
});

describe('cameraTarget', () => {
  it('rides the ball unless there is none or motion is reduced', () => {
    const state = createState({ random });
    expect(cameraTarget(state)).toBe(0);
    state.ball = ball({ z: 200 });
    expect(cameraTarget(state)).toBe(CAMERA_RIDE * 200);
    state.reducedMotion = true;
    expect(cameraTarget(state)).toBe(0);
  });
});

describe('tierFor', () => {
  it('names the tier', () => {
    expect(tierFor(0)).toBe('WIMP');
    expect(tierFor(99)).toBe('WIMP');
    expect(tierFor(100)).toBe('NOT BAD');
    expect(tierFor(200)).toBe('STRONG');
    expect(tierFor(300)).toBe('HERCULES');
  });
});

describe('towerHeight', () => {
  it('climbs to the bell and stops there', () => {
    expect(towerHeight(0)).toBe(0);
    expect(towerHeight(150)).toBe(0.5);
    expect(towerHeight(1000)).toBe(1);
  });
});

describe('isMuteButton', () => {
  it('is true on the button and false elsewhere', () => {
    const { x, y, size } = MUTE_BUTTON;
    expect(isMuteButton(x + size / 2, y + size / 2)).toBe(true);
    expect(isMuteButton(WIDTH / 2, 250)).toBe(false);
  });
});
