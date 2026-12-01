import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';
import {
  addBurst,
  addFlash,
  addFloatingText,
  addRing,
  addShake,
  addTrail,
  createEffects,
  drawEffects,
  drawFlash,
  shakeOffset,
  stepEffects,
  type Effects,
  type Random,
} from '../water-cannon/effects';
import { createSfx } from './sfx';

const { width: WIDTH, height: HEIGHT } = theme.canvas;
const { colors } = theme;

// World units, roughly centimetres: x across the lane (0 is the centre line),
// y up, z down the lane away from the player.

// Round
export const BALLS = 9;

// Lane
/** Rail to rail. */
export const LANE_W = 60;
export const BALL_R = 4;
/** Furthest the ball's centre gets from the centre line. */
export const LANE_HALF = LANE_W / 2 - BALL_R;
export const BALL_START_Z = 20;
/** Units/s² taken off vz while rolling. */
export const LANE_FRICTION = 30;
/** Share of vx kept (and flipped) on a side-rail bounce. */
export const RAIL_RESTITUTION = 0.6;

// Ramp lip and target board
/** The lip; crossing it launches the ball. */
export const RAMP_Z = 320;
/** The lip rises over the last 20 units of lane. */
export const RAMP_LEN = 20;
export const RAMP_H = 6;
/** vy = vz * RAMP_LIFT on the hop. */
export const RAMP_LIFT = 0.8;
/** Slower than this at the lip: no hop, "Too soft!". */
export const RAMP_MIN_SPEED = 120;
/** Foot of the board; the 20 units before it are the well. */
export const BOARD_Z = 340;
export const BOARD_TILT = (40 * Math.PI) / 180;
/** Length of the board along its slope. */
export const BOARD_LEN = 90;
/** The back wall, about 408.9. */
export const BACK_Z = BOARD_Z + BOARD_LEN * Math.cos(BOARD_TILT);
/** Share of vz kept (and flipped) on a back-wall bounce. */
export const BACK_RESTITUTION = 0.4;
/** Units/s², only while airborne. */
export const GRAVITY = 980;
/** Longest physics substep, in seconds. */
export const SUBSTEP = 1 / 240;

// Rings and pockets, in board coordinates (u across, v up the slope from the foot)
export const RING_V = 50;
/** Inside out. */
export const RINGS = [
  { points: 50, radius: 6 },
  { points: 40, radius: 13 },
  { points: 30, radius: 20 },
  { points: 20, radius: 28 },
  { points: 10, radius: 42 },
] as const;
/** The two 100-point corner pockets. */
export const POCKETS = [
  { u: -21, v: 80 },
  { u: 21, v: 80 },
] as const;
export const POCKET_R = 6;
export const POCKET_POINTS = 100;

// Hot ring
/** 100 lights both pockets. */
export const HOT_CHOICES = [10, 20, 30, 40, 50, 100] as const;
/** Seconds between hot-ring changes. */
export const HOT_INTERVAL = 3.5;
export const HOT_MULTIPLIER = 2;
/** Seconds a ring glows after a ball lands in it. */
export const LIT_TIME = 0.8;

// Bell tower
export const BELL_SCORE = 300;
export const BELL_BONUS = 100;
export const TIERS = [
  { name: 'WIMP', from: 0 },
  { name: 'NOT BAD', from: 100 },
  { name: 'STRONG', from: 200 },
  { name: 'HERCULES', from: BELL_SCORE },
] as const;
/** Per second. */
export const PUCK_EASE = 3;
/** Seconds the bell swings after it rings. */
export const BELL_SWING = 1.2;
/** Staggered firework bursts when the bell rings. */
export const FIREWORKS = 5;
/** Seconds between the fireworks. */
export const FIREWORK_STAGGER = 0.18;

// Camera (pinhole, fixed height, looking down the lane)
export const FOCAL = 1200;
/** The camera sits this far behind camZ. */
export const CAM_DIST = 120;
/** Camera height; a point at y = CAM_H projects onto the horizon. */
export const CAM_H = 40;
/** Screen y of the horizon. */
export const HORIZON_Y = 120;
/** Points closer than this to the camera are not drawn. */
export const NEAR_DEPTH = 10;
/** camZ eases towards this share of the ball's z. */
export const CAMERA_RIDE = 0.5;
/** Per second. */
export const CAMERA_EASE = 4;

// Flick
/** Only the last 100 ms of the drag count. */
export const FLICK_WINDOW_MS = 100;
/** A smaller upward drag is not a flick. */
export const FLICK_MIN_PX = 12;
/** Canvas px/s upward → vz. */
export const FLICK_Z_SCALE = 0.15;
/** Canvas px/s sideways → vx. */
export const FLICK_X_SCALE = 0.05;
export const MIN_VZ = 150;
export const MAX_VZ = 380;
export const MAX_VX = 60;

// Effects
/** Landing effects start within this many seconds, staggered. */
export const LAND_STAGGER = 0.12;

/** Mute button, top right. */
export const MUTE_BUTTON = { x: WIDTH - 44, y: 12, size: 32 } as const;

// The bell tower, drawn flat at the right of the booth.
const TOWER_X = WIDTH - 70;
const TOWER_TOP = 80;
const TOWER_BOTTOM = 440;
/** Height of the cabinet walls above the surface. */
const WALL_H = 30;

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** False while rolling on the lane, true after the hop. */
  airborne: boolean;
  /** Radians, for the highlight; grows with distance rolled. */
  spin: number;
}

export type RollEvent =
  | { type: 'hop' }
  /** A side rail or the back wall. */
  | { type: 'rail' }
  /** `points` is the ring's value, before ×2. */
  | { type: 'land'; points: number; hot: boolean }
  | { type: 'gutter'; reason: 'soft' | 'miss' }
  | { type: 'bell' }
  | { type: 'over' };

export interface RollAndRingState {
  /** The ball on the lane, or null when the next one is ready. */
  ball: Ball | null;
  ballsLeft: number;
  score: number;
  phase: 'playing' | 'over';
  /** The hot ring's points, one of HOT_CHOICES. */
  hot: number;
  /** Counts down from HOT_INTERVAL. */
  hotTimer: number;
  /** Per HOT_CHOICES index, seconds of glow left. */
  lit: number[];
  bellRung: boolean;
  /** Counts down from BELL_SWING after the bell rings. */
  bellSwing: number;
  /** 0..1, eases towards towerHeight(score). */
  puck: number;
  camZ: number;
  /** Seconds since the round began, for bulbs and pulses. */
  time: number;
  reducedMotion: boolean;
  effects: Effects;
  /** Drained by start() into sfx every frame. */
  events: RollEvent[];
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// The 3D model

/** Where a world point lands on the canvas, or null when it is too close to the camera. */
export function project(
  x: number,
  y: number,
  z: number,
  camZ: number,
): { sx: number; sy: number; scale: number } | null {
  const depth = z - camZ + CAM_DIST;
  if (depth < NEAR_DEPTH) return null;
  const scale = FOCAL / depth;
  return { sx: WIDTH / 2 + x * scale, sy: HORIZON_Y + (CAM_H - y) * scale, scale };
}

/** The height of the surface under the ball. */
export function surfaceY(z: number): number {
  if (z < RAMP_Z - RAMP_LEN) return 0;
  if (z < RAMP_Z) return ((z - (RAMP_Z - RAMP_LEN)) / RAMP_LEN) * RAMP_H;
  if (z < BOARD_Z) return 0;
  return (Math.min(z, BACK_Z) - BOARD_Z) * Math.tan(BOARD_TILT);
}

/** World x, z on the board → board coordinates. */
export function boardLocal(x: number, z: number): { u: number; v: number } {
  return { u: x, v: (z - BOARD_Z) / Math.cos(BOARD_TILT) };
}

/** Board coordinates → the world point on the board. */
export function boardPoint(u: number, v: number): { x: number; y: number; z: number } {
  return { x: u, y: v * Math.sin(BOARD_TILT), z: BOARD_Z + v * Math.cos(BOARD_TILT) };
}

/** The points for a landing at (u, v): pockets first, then the rings inside out, 0 for the gutter. */
export function ringAt(u: number, v: number): number {
  for (const p of POCKETS) if (Math.hypot(u - p.u, v - p.v) <= POCKET_R) return POCKET_POINTS;
  const d = Math.hypot(u, v - RING_V);
  for (const ring of RINGS) if (d <= ring.radius) return ring.points;
  return 0;
}

/** Where a press at canvas x `px` starts the ball, using the resting camera. */
export function laneXFromScreen(px: number): number {
  const scale = FOCAL / (BALL_START_Z + CAM_DIST);
  return clamp((px - WIDTH / 2) / scale, -LANE_HALF, LANE_HALF);
}

/** The camZ the camera eases towards. */
export function cameraTarget(state: RollAndRingState): number {
  if (state.reducedMotion || !state.ball) return 0;
  return CAMERA_RIDE * state.ball.z;
}

// Flick input

/** The ball's velocity from a drag, or null when the drag is not an upward flick. */
export function flickToVelocity(
  samples: readonly { x: number; y: number; t: number }[],
): { vx: number; vz: number } | null {
  if (samples.length < 2) return null;
  const last = samples[samples.length - 1];
  const recent = samples.filter((s) => s.t >= last.t - FLICK_WINDOW_MS);
  const first = recent[0];
  const seconds = (last.t - first.t) / 1000;
  // Screen y grows downward.
  const up = first.y - last.y;
  if (seconds <= 0 || up < FLICK_MIN_PX) return null;
  return {
    vx: clamp(((last.x - first.x) / seconds) * FLICK_X_SCALE, -MAX_VX, MAX_VX),
    vz: clamp((up / seconds) * FLICK_Z_SCALE, MIN_VZ, MAX_VZ),
  };
}

// The round

export function createState(
  options: { reducedMotion?: boolean; random?: Random } = {},
): RollAndRingState {
  const { reducedMotion = false, random = Math.random } = options;
  return {
    ball: null,
    ballsLeft: BALLS,
    score: 0,
    phase: 'playing',
    hot: pickHot(0, random),
    hotTimer: HOT_INTERVAL,
    lit: HOT_CHOICES.map(() => 0),
    bellRung: false,
    bellSwing: 0,
    puck: 0,
    camZ: 0,
    time: 0,
    reducedMotion,
    effects: createEffects(),
    events: [],
  };
}

/** A new hot ring, never the same as `previous`. */
export function pickHot(previous: number, random: Random): number {
  const options = HOT_CHOICES.filter((p) => p !== previous);
  return options[Math.floor(random() * options.length)];
}

/** Puts a new ball on the lane. False, with nothing changed, when no ball can be rolled. */
export function roll(state: RollAndRingState, startX: number, vx: number, vz: number): boolean {
  if (state.phase !== 'playing' || state.ball !== null || state.ballsLeft === 0) return false;
  state.ball = {
    x: clamp(startX, -LANE_HALF, LANE_HALF),
    y: 0,
    z: BALL_START_Z,
    vx: clamp(vx, -MAX_VX, MAX_VX),
    vy: 0,
    vz: clamp(vz, MIN_VZ, MAX_VZ),
    airborne: false,
    spin: 0,
  };
  state.ballsLeft--;
  return true;
}

/** The neon colour of each ring, by its points. */
export function ringColor(points: number): string {
  switch (points) {
    case 20:
      return colors.water;
    case 30:
      return colors.stripeB;
    case 40:
      return colors.stripeA;
    case 50:
      return colors.accent;
    case 100:
      return colors.danger;
    default:
      return colors.muted;
  }
}

/** The ball's screen position, or the bullseye's when there is no ball. */
function ballScreen(state: RollAndRingState): { x: number; y: number } {
  const p = state.ball
    ? project(state.ball.x, state.ball.y, state.ball.z, state.camZ)
    : (() => {
        const b = boardPoint(0, RING_V);
        return project(b.x, b.y, b.z, state.camZ);
      })();
  return p ? { x: p.sx, y: p.sy } : { x: WIDTH / 2, y: HEIGHT / 2 };
}

/** Scores a ball that came to rest in a ring or pocket, and rings the bell when it is due. */
export function scoreLanding(state: RollAndRingState, points: number, random: Random): void {
  const hot = points === state.hot;
  const awarded = hot ? points * HOT_MULTIPLIER : points;
  state.score += awarded;
  state.lit[(HOT_CHOICES as readonly number[]).indexOf(points)] = LIT_TIME;
  state.events.push({ type: 'land', points, hot });

  const { effects } = state;
  const { x, y } = ballScreen(state);
  const color = ringColor(points);
  const delay = () => random() * LAND_STAGGER;
  addBurst(
    effects,
    { x, y, count: 24, speed: 260, colors: [color, colors.text], delay: delay() },
    random,
  );
  addRing(effects, { x, y, maxRadius: 60, color, delay: delay() });
  addFloatingText(effects, { x, y: y - 12, text: `+${awarded}`, color, delay: delay() });
  if (!state.reducedMotion) addShake(effects, { strength: 6, delay: delay() });
  addFlash(effects, { color, alpha: 0.18, delay: delay() });
  if (hot) {
    addFloatingText(effects, {
      x,
      y: y - 40,
      text: '×2 HOT!',
      color: colors.accent,
      rise: 90,
      delay: delay(),
    });
  }
  if (points === POCKET_POINTS) {
    addBurst(
      effects,
      {
        x,
        y,
        count: 60,
        speed: 420,
        colors: [
          colors.stripeA,
          colors.stripeB,
          colors.accent,
          colors.water,
          colors.danger,
          colors.text,
        ],
        delay: delay(),
      },
      random,
    );
    if (!state.reducedMotion) addShake(effects, { strength: 12, delay: delay() });
  }

  if (!state.bellRung && state.score >= BELL_SCORE) {
    state.bellRung = true;
    state.score += BELL_BONUS;
    state.bellSwing = BELL_SWING;
    state.events.push({ type: 'bell' });
    ringBell(state, random);
  }
}

/** Fireworks over the tower, a ring at the bell, a gold flash and the bonus text. */
export function ringBell(state: RollAndRingState, random: Random): void {
  const { effects } = state;
  for (let i = 0; i < FIREWORKS; i++) {
    addBurst(
      effects,
      {
        x: TOWER_X - 60 + (i % 3) * 40,
        y: 50 + (i % 2) * 40,
        count: 40,
        speed: 340,
        colors: [colors.accent, colors.stripeA, colors.water, colors.text],
        delay: i * FIREWORK_STAGGER,
      },
      random,
    );
  }
  addRing(effects, { x: TOWER_X, y: TOWER_TOP - 14, maxRadius: 70, color: colors.accent });
  addFlash(effects, { color: colors.accent, alpha: 0.35 });
  addFloatingText(effects, {
    x: WIDTH - 140,
    y: TOWER_TOP + 60,
    text: `DING! +${BELL_BONUS}`,
    color: colors.accent,
  });
  if (!state.reducedMotion) addShake(effects, { strength: 14 });
}

/** The `name` of the tier the score has reached. */
export function tierFor(score: number): string {
  let name: string = TIERS[0].name;
  for (const tier of TIERS) if (tier.from <= score) name = tier.name;
  return name;
}

/** How far up the tower the score is, from 0 to 1. */
export function towerHeight(score: number): number {
  return Math.min(score / BELL_SCORE, 1);
}

/** True inside the mute button's square. */
export function isMuteButton(x: number, y: number): boolean {
  const { x: left, y: top, size } = MUTE_BUTTON;
  return x >= left && x <= left + size && y >= top && y <= top + size;
}

/** Ends the ball on the lane without points. */
function gutter(state: RollAndRingState, reason: 'soft' | 'miss', random: Random): void {
  state.events.push({ type: 'gutter', reason });
  const { x, y } = ballScreen(state);
  addBurst(state.effects, { x, y, count: 8, speed: 60, colors: [colors.muted] }, random);
  addFloatingText(state.effects, {
    x,
    y: y - 12,
    text: reason === 'soft' ? 'Too soft!' : 'Gutter',
    color: colors.muted,
  });
  state.ball = null;
}

/** Moves the ball one substep of `h` seconds. Returns true once it has landed or gone in the gutter. */
function substep(state: RollAndRingState, ball: Ball, h: number, random: Random): boolean {
  const rails = () => {
    if (Math.abs(ball.x) > LANE_HALF) {
      ball.x = Math.sign(ball.x) * LANE_HALF;
      ball.vx = -ball.vx * RAIL_RESTITUTION;
      state.events.push({ type: 'rail' });
    }
  };

  if (!ball.airborne) {
    ball.vz -= LANE_FRICTION * h;
    if (ball.vz <= 0) {
      gutter(state, 'soft', random);
      return true;
    }
    ball.x += ball.vx * h;
    ball.z += ball.vz * h;
    ball.spin += (ball.vz * h) / BALL_R;
    rails();
    ball.y = surfaceY(ball.z);
    if (ball.z >= RAMP_Z) {
      if (ball.vz < RAMP_MIN_SPEED) {
        gutter(state, 'soft', random);
        return true;
      }
      ball.airborne = true;
      ball.vy = ball.vz * RAMP_LIFT;
      ball.y = RAMP_H;
      state.events.push({ type: 'hop' });
      const lip = project(ball.x, RAMP_H, RAMP_Z, state.camZ);
      if (lip) {
        addBurst(
          state.effects,
          {
            x: lip.sx,
            y: lip.sy,
            count: 10,
            speed: 80,
            colors: [colors.muted, colors.wood],
            life: 0.4,
          },
          random,
        );
      }
    }
    return false;
  }

  ball.vy -= GRAVITY * h;
  ball.x += ball.vx * h;
  ball.z += ball.vz * h;
  ball.y += ball.vy * h;
  rails();
  if (ball.z > BACK_Z - BALL_R) {
    ball.z = BACK_Z - BALL_R;
    ball.vz = -ball.vz * BACK_RESTITUTION;
    state.events.push({ type: 'rail' });
  }
  if (ball.vy < 0 && ball.y <= surfaceY(ball.z)) {
    if (ball.z < BOARD_Z) {
      gutter(state, 'miss', random);
      return true;
    }
    const { u, v } = boardLocal(ball.x, ball.z);
    const points = ringAt(u, v);
    if (points === 0) {
      gutter(state, 'miss', random);
    } else {
      scoreLanding(state, points, random);
      state.ball = null;
    }
    return true;
  }
  return false;
}

/** Advances the round by `dt` seconds. */
export function step(state: RollAndRingState, dt: number, random: Random): void {
  // 1 · Clock.
  state.time += dt;
  state.bellSwing = Math.max(0, state.bellSwing - dt);
  state.lit = state.lit.map((t) => Math.max(0, t - dt));

  // 2 · Hot ring.
  if (state.phase === 'playing') {
    state.hotTimer -= dt;
    if (state.hotTimer <= 0) {
      state.hot = pickHot(state.hot, random);
      state.hotTimer += HOT_INTERVAL;
    }
  }

  // 3 · Physics, in equal substeps no longer than SUBSTEP.
  const ball = state.ball;
  const before = ball && project(ball.x, ball.y, ball.z, state.camZ);
  if (ball) {
    const n = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-9));
    const h = dt / n;
    for (let i = 0; i < n; i++) if (substep(state, ball, h, random)) break;
  }

  // 4 · Trail.
  if (state.ball && before && dt > 0) {
    const after = project(state.ball.x, state.ball.y, state.ball.z, state.camZ);
    if (after) {
      addTrail(
        state.effects,
        {
          x: after.sx,
          y: after.sy,
          vx: (after.sx - before.sx) / dt,
          vy: (after.sy - before.sy) / dt,
          count: 2,
          colors: [colors.stripeB, colors.muted],
        },
        random,
      );
    }
  }

  // 5 · Camera.
  state.camZ += (cameraTarget(state) - state.camZ) * Math.min(1, CAMERA_EASE * dt);

  // 6 · Puck.
  state.puck += (towerHeight(state.score) - state.puck) * Math.min(1, PUCK_EASE * dt);

  // 7 · Effects.
  stepEffects(state.effects, dt);

  // 8 · Game over.
  if (state.phase === 'playing' && state.ballsLeft === 0 && state.ball === null) {
    state.phase = 'over';
    state.events.push({ type: 'over' });
  }
}

/** Rolls one ball at 60 frames a second and returns the ring it lands in, or 0 for the gutter. */
export function simulateRoll(
  startX: number,
  vx: number,
  vz: number,
  random: Random = () => 0.5,
): number {
  const state = createState({ random });
  roll(state, startX, vx, vz);
  for (let frame = 0; frame < 600 && state.ball !== null; frame++) step(state, 1 / 60, random);
  const land = state.events.find((e) => e.type === 'land');
  return land ? land.points : 0;
}

// Drawing

type Point3 = readonly [x: number, y: number, z: number];

/** Traces a closed path through world points. False, with nothing traced, if any is behind the camera. */
function tracePolygon(ctx: CanvasRenderingContext2D, points: readonly Point3[], camZ: number) {
  const projected = points.map(([x, y, z]) => project(x, y, z, camZ));
  if (projected.some((p) => p === null)) return false;
  ctx.beginPath();
  projected.forEach((p, i) => (i === 0 ? ctx.moveTo(p!.sx, p!.sy) : ctx.lineTo(p!.sx, p!.sy)));
  ctx.closePath();
  return true;
}

function fillPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly Point3[],
  camZ: number,
  color: string,
) {
  if (!tracePolygon(ctx, points, camZ)) return;
  ctx.fillStyle = color;
  ctx.fill();
}

/** z values from `from` to `to`, about every `every` units, both ends included. */
function zSteps(from: number, to: number, every: number): number[] {
  const n = Math.max(1, Math.ceil((to - from) / every));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

function drawRings(ctx: CanvasRenderingContext2D, state: RollAndRingState) {
  const { camZ } = state;
  const pulse = 2 * (1 + Math.sin(state.time * 10));
  const circle = (cu: number, cv: number, radius: number) =>
    Array.from({ length: 32 }, (_, i): Point3 => {
      const a = (i / 32) * Math.PI * 2;
      const b = boardPoint(cu + radius * Math.cos(a), cv + radius * Math.sin(a));
      return [b.x, b.y, b.z];
    });
  const centre = boardPoint(0, RING_V);
  const scale = project(centre.x, centre.y, centre.z, camZ)?.scale ?? 1;
  const label = (text: string, u: number, v: number, color: string) => {
    const b = boardPoint(u, v);
    const p = project(b.x, b.y, b.z, camZ);
    if (!p) return;
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.fillText(text, p.sx, p.sy);
  };

  // Keep the rings on the board.
  ctx.save();
  const top = surfaceY(BACK_Z);
  const half = LANE_W / 2;
  if (
    tracePolygon(
      ctx,
      [
        [-half, 0, BOARD_Z],
        [half, 0, BOARD_Z],
        [half, top, BACK_Z],
        [-half, top, BACK_Z],
      ],
      camZ,
    )
  ) {
    ctx.clip();
  }
  ctx.font = canvasFont('small', 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const neon = (points: number) => {
    const lit = state.lit[(HOT_CHOICES as readonly number[]).indexOf(points)];
    const isHot = state.hot === points;
    ctx.shadowColor = ringColor(points);
    ctx.shadowBlur = 12 + 20 * (lit / LIT_TIME);
    ctx.lineWidth = (3 * scale) / 2 + (isHot ? pulse : 0);
    ctx.strokeStyle = isHot ? colors.accent : ringColor(points);
  };

  for (const ring of [...RINGS].reverse()) {
    if (!tracePolygon(ctx, circle(0, RING_V, ring.radius), camZ)) continue;
    neon(ring.points);
    ctx.stroke();
    const v = ring.points === 50 ? RING_V : RING_V - ring.radius + 3.5;
    label(String(ring.points), 0, v, ringColor(ring.points));
  }

  for (const pocket of POCKETS) {
    if (!tracePolygon(ctx, circle(pocket.u, pocket.v, POCKET_R), camZ)) continue;
    ctx.shadowBlur = 0;
    ctx.fillStyle = colors.background;
    ctx.fill();
    neon(POCKET_POINTS);
    if (state.hot !== POCKET_POINTS) ctx.strokeStyle = colors.danger;
    ctx.stroke();
    label(String(POCKET_POINTS), pocket.u, pocket.v - POCKET_R - 3.5, colors.danger);
  }
  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  state: RollAndRingState,
  aimX: number,
  pressing: boolean,
) {
  const { ball, camZ } = state;
  if (ball) {
    const ground = surfaceY(ball.z);
    const shadow = project(ball.x, ground, ball.z, camZ);
    if (shadow) {
      const r = (BALL_R * shadow.scale) / (1 + Math.max(0, ball.y - ground) / 20);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = colors.background;
      ctx.beginPath();
      ctx.ellipse(shadow.sx, shadow.sy, r, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawEffects(ctx, state.effects);

  const at = ball
    ? project(ball.x, ball.y + BALL_R, ball.z, camZ)
    : state.phase === 'playing'
      ? project(aimX, BALL_R, BALL_START_Z, camZ)
      : null;
  if (!at) return;
  const r = BALL_R * at.scale;
  ctx.save();
  if (!ball) ctx.globalAlpha = 0.4;
  ctx.fillStyle = colors.stripeB;
  ctx.strokeStyle = colors.muted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(at.sx, at.sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = colors.text;
  ctx.beginPath();
  const spin = ball ? ball.spin : 0;
  ctx.arc(at.sx, at.sy, r * 0.6, spin, spin + 0.9);
  ctx.stroke();
  ctx.restore();

  if (!ball && !pressing) {
    ctx.fillStyle = colors.muted;
    ctx.font = canvasFont('small');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Flick up to roll', at.sx, at.sy + r + 20);
  }
}

function drawTower(ctx: CanvasRenderingContext2D, state: RollAndRingState) {
  const span = TOWER_BOTTOM - TOWER_TOP;
  ctx.save();
  ctx.fillStyle = colors.wood;
  ctx.fillRect(TOWER_X - 6, TOWER_TOP, 12, span);

  ctx.font = canvasFont('small');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const current = tierFor(state.score);
  for (const tier of TIERS) {
    const y = TOWER_BOTTOM - (tier.from / BELL_SCORE) * span;
    ctx.fillStyle = tier.name === current ? colors.accent : colors.muted;
    ctx.fillText(tier.name, TOWER_X - 14, y);
  }

  const puckY = TOWER_BOTTOM - state.puck * span;
  ctx.fillStyle = colors.danger;
  ctx.fillRect(TOWER_X - 12, puckY - 5, 24, 10);

  // The bell, hanging from the top of the tower.
  ctx.translate(TOWER_X, TOWER_TOP - 26);
  ctx.rotate(0.4 * Math.sin(state.time * 20) * (state.bellSwing / BELL_SWING));
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(-8, 14, -16, 22);
  ctx.lineTo(16, 22);
  ctx.quadraticCurveTo(8, 14, 6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 24, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMuteButton(ctx: CanvasRenderingContext2D, muted: boolean) {
  const { x, y, size } = MUTE_BUTTON;
  const cy = y + size / 2;
  ctx.save();
  ctx.fillStyle = colors.text;
  ctx.strokeStyle = colors.text;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 4, cy - 5);
  ctx.lineTo(x + 10, cy - 5);
  ctx.lineTo(x + 18, cy - 12);
  ctx.lineTo(x + 18, cy + 12);
  ctx.lineTo(x + 10, cy + 5);
  ctx.lineTo(x + 4, cy + 5);
  ctx.closePath();
  ctx.fill();
  if (!muted) {
    for (const r of [6, 11]) {
      ctx.beginPath();
      ctx.arc(x + 18, cy, r, -Math.PI / 4, Math.PI / 4);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = colors.danger;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + size - 2);
    ctx.lineTo(x + size - 2, y + 2);
    ctx.stroke();
  }
  ctx.restore();
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: RollAndRingState,
  aimX: number,
  pressing: boolean,
  muted: boolean,
) {
  const { camZ } = state;
  const near = Math.max(0, camZ - CAM_DIST + NEAR_DEPTH);
  const half = LANE_W / 2;

  // 1 · Background and shake.
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const shake = shakeOffset(state.effects);
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 2 · Cabinet walls, following the surface.
  const wallZs = zSteps(near, BACK_Z, 20);
  for (const side of [-half, half]) {
    fillPolygon(
      ctx,
      [
        ...wallZs.map((z): Point3 => [side, surfaceY(z), z]),
        ...[...wallZs].reverse().map((z): Point3 => [side, surfaceY(z) + WALL_H, z]),
      ],
      camZ,
      colors.surface,
    );
  }

  // 3 · Lane, with a few lighter boards.
  const rampFoot = RAMP_Z - RAMP_LEN;
  fillPolygon(
    ctx,
    [
      [-half, 0, near],
      [half, 0, near],
      [half, 0, rampFoot],
      [-half, 0, rampFoot],
    ],
    camZ,
    colors.wood,
  );
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = colors.muted;
  ctx.lineWidth = 1;
  for (let x = -half + 10; x < half; x += 10) {
    const a = project(x, 0, near, camZ);
    const b = project(x, 0, rampFoot, camZ);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }
  ctx.restore();

  // 4 · Marquee bulbs, counted from the board so the chase runs towards it.
  ctx.save();
  const bulbs = Math.floor(BACK_Z / 20);
  for (let i = 0; i <= bulbs; i++) {
    const z = BACK_Z - i * 20;
    if (z < near) break;
    const lit = (i + Math.floor(state.time * 8)) % 3 === 0;
    ctx.fillStyle = lit ? colors.accent : colors.muted;
    ctx.shadowColor = colors.accent;
    ctx.shadowBlur = lit ? 10 : 0;
    for (const side of [-half, half]) {
      const p = project(side, surfaceY(z) + WALL_H, z, camZ);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 2 * p.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 5 · Ramp, well and board.
  fillPolygon(
    ctx,
    [
      [-half, 0, rampFoot],
      [half, 0, rampFoot],
      [half, RAMP_H, RAMP_Z],
      [-half, RAMP_H, RAMP_Z],
    ],
    camZ,
    colors.wood,
  );
  fillPolygon(
    ctx,
    [
      [-half, RAMP_H, RAMP_Z],
      [half, RAMP_H, RAMP_Z],
      [half, 0, BOARD_Z],
      [-half, 0, BOARD_Z],
    ],
    camZ,
    colors.background,
  );
  const top = surfaceY(BACK_Z);
  fillPolygon(
    ctx,
    [
      [-half, 0, BOARD_Z],
      [half, 0, BOARD_Z],
      [half, top, BACK_Z],
      [-half, top, BACK_Z],
    ],
    camZ,
    colors.surface,
  );

  // 6 · Rings and pockets.
  drawRings(ctx, state);

  // 7, 8, 9 · Ball shadow, effects, then the ball or the ghost ball.
  drawBall(ctx, state, aimX, pressing);

  // 10 · Bell tower.
  drawTower(ctx, state);

  // 11 · HUD, outside the shake.
  ctx.restore();
  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.fillText(`Balls ${state.ballsLeft}/${BALLS}`, WIDTH - 110, HEIGHT - 20);
  drawMuteButton(ctx, muted);

  // 12 · Flash.
  drawFlash(ctx, state.effects, WIDTH, HEIGHT);

  // 13 · Game over.
  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`You scored ${state.score}`, WIDTH / 2, HEIGHT / 2 - 20);
    ctx.font = canvasFont('body', 'bold');
    ctx.fillText(tierFor(state.score), WIDTH / 2, HEIGHT / 2 + 16);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 52);
  }
}

export const rollAndRing: CarnivalGame = {
  id: 'roll-and-ring',
  name: 'Roll & Ring',
  description: 'Flick the ball up the lane, hit the hot ring, and ring the bell.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const oldTouchAction = canvas.style.touchAction;
    canvas.style.touchAction = 'none';

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sfx = createSfx(MAX_VZ);
    let state = createState({ reducedMotion });
    let scoreRecorded = false;
    let samples: { x: number; y: number; t: number }[] = [];
    let pressing = false;
    // Lane x of the press: where the ball will start.
    let pressX = 0;
    // Lane x under the pointer, for the ghost ball.
    let aimX = 0;

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onDown = (event: PointerEvent) => {
      // The AudioContext is created here, on the first press.
      sfx.unlock();
      const p = toCanvas(event);
      if (isMuteButton(p.x, p.y)) {
        sfx.toggleMute();
        return;
      }
      if (state.phase === 'over') {
        state = createState({ reducedMotion });
        scoreRecorded = false;
        return;
      }
      canvas.setPointerCapture(event.pointerId);
      pressing = true;
      pressX = laneXFromScreen(p.x);
      samples = [{ ...p, t: event.timeStamp }];
    };
    const onMove = (event: PointerEvent) => {
      const p = toCanvas(event);
      aimX = laneXFromScreen(p.x);
      if (pressing) samples.push({ ...p, t: event.timeStamp });
    };
    const onUp = (event: PointerEvent) => {
      if (!pressing) return;
      pressing = false;
      samples.push({ ...toCanvas(event), t: event.timeStamp });
      const v = flickToVelocity(samples);
      if (v) roll(state, pressX, v.vx, v.vz);
    };
    const onCancel = () => {
      pressing = false;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'm' || event.key === 'M') sfx.toggleMute();
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt, Math.random);
      for (const e of state.events) sfx.play(e);
      state.events.length = 0;
      sfx.roll(state.ball && !state.ball.airborne ? state.ball.vz : 0);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(rollAndRing.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, pressing ? pressX : aimX, pressing, sfx.muted);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      canvas.style.touchAction = oldTouchAction;
      sfx.close();
    };
  },
};

export default rollAndRing;
