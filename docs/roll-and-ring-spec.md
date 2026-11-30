# Tessl Carnival · Game Spec: Roll & Ring

## Overview

A Skee-Ball lane runs away from you in real 3D perspective. Flick up to roll the ball: it rolls
down the lane, hops the ramp lip and lands on a tilted target board with neon rings worth 10, 20,
30, 40 and 50, and two 100-point pockets in the top corners. Where you press sets where the ball
starts across the lane, and the side rails allow bank shots.

Two small extras sit on top of the Skee-Ball core:

- **The hot ring (from Whac-a-Mole).** Every few seconds one ring, or the pair of 100 pockets,
  lights up and pulses. A ball that lands in it scores double. It never picks the same ring twice in
  a row.
- **The bell tower (from High Striker).** A tower beside the lane shows your score climbing through
  four tiers: WIMP, NOT BAD, STRONG, HERCULES. When your score crosses `BELL_SCORE` the puck hits the
  bell: a bell sound, fireworks, a gold flash and a one-off `BELL_BONUS`.

While the ball rolls, the camera rides down the lane behind it, so the board grows as the ball
nears it. You have 9 balls, one on the lane at a time. This is the first booth with sound, all of it
made in code with WebAudio.

## Registration

`id: 'roll-and-ring'`

Folder: `src/games/roll-and-ring/`\
Default export: `rollAndRing`

## Display

Roll & Ring

"Flick the ball up the lane, hit the hot ring, and ring the bell."

flick input · 3D perspective lane · camera ride · hot ring · bell tower · WebAudio sound ·
reuses water-cannon/effects.ts

## Files to Create

| File           | Contents                                                                         |
| -------------- | -------------------------------------------------------------------------------- |
| `game.ts`      | All game logic, the 3D model, drawing and the `rollAndRing` default export.      |
| `sfx.ts`       | The pure sound recipes and `createSfx()`, the only code that touches WebAudio.   |
| `game.test.ts` | Vitest unit tests for every pure function in `game.ts`. See Tests.               |
| `sfx.test.ts`  | Vitest unit tests for the sound recipes in `sfx.ts`. No `AudioContext` is built. |
| `README.md`    | How to play, scoring table, sound, files list.                                   |

**Import effects from water-cannon.** Import `addBurst`, `addRing`, `addFloatingText`, `addShake`,
`addFlash`, `addTrail`, `createEffects`, `drawEffects`, `drawFlash`, `shakeOffset`, `stepEffects`,
`Effects` and `Random` from `'../water-cannon/effects'`, as Pop & Topple does. The file is used as it
is: no change to it.

Import `canvasFont`, `recordScore`, `theme` and the `CarnivalGame` type from `'../../carnival'`.

## Constants

All lengths are world units (think centimetres). World coordinates: `x` across the lane (0 is the
centre line), `y` up, `z` down the lane away from the player.

```ts
const { width: WIDTH, height: HEIGHT } = theme.canvas;
// Canvas is 800 × 500

// Round
export const BALLS = 9; // balls per round, the classic count

// Lane
export const LANE_W = 60; // rail to rail
export const BALL_R = 4;
export const LANE_HALF = LANE_W / 2 - BALL_R; // 26: furthest the ball's centre gets from the centre line
export const BALL_START_Z = 20; // where each ball starts
export const LANE_FRICTION = 30; // units/s² taken off vz while rolling
export const RAIL_RESTITUTION = 0.6; // vx kept (and flipped) on a side-rail bounce

// Ramp lip and target board
export const RAMP_Z = 320; // the lip; crossing it launches the ball
export const RAMP_LEN = 20; // the lip rises over the last 20 units of lane
export const RAMP_H = 6; // height of the lip
export const RAMP_LIFT = 0.8; // vy = vz * RAMP_LIFT on the hop
export const RAMP_MIN_SPEED = 120; // slower than this at the lip: no hop, "Too soft!"
export const BOARD_Z = 340; // foot of the board; the 20 units before it are the well
export const BOARD_TILT = (40 * Math.PI) / 180; // board rises at 40°
export const BOARD_LEN = 90; // length of the board along its slope
export const BACK_Z = BOARD_Z + BOARD_LEN * Math.cos(BOARD_TILT); // ≈ 408.9, the back wall
export const BACK_RESTITUTION = 0.4; // vz kept (and flipped) on a back-wall bounce
export const GRAVITY = 980; // units/s², only while airborne
export const SUBSTEP = 1 / 240; // longest physics substep, in seconds

// Rings and pockets, in board coordinates (u across, v up the slope from the foot)
export const RING_V = 50; // centre of the concentric rings
export const RINGS = [
  { points: 50, radius: 6 },
  { points: 40, radius: 13 },
  { points: 30, radius: 20 },
  { points: 20, radius: 28 },
  { points: 10, radius: 42 },
] as const; // inside out
export const POCKETS = [
  { u: -21, v: 80 },
  { u: 21, v: 80 },
] as const; // the two 100-point corner pockets
export const POCKET_R = 6;
export const POCKET_POINTS = 100;

// Hot ring
export const HOT_CHOICES = [10, 20, 30, 40, 50, 100] as const; // 100 lights both pockets
export const HOT_INTERVAL = 3.5; // seconds between hot-ring changes
export const HOT_MULTIPLIER = 2;
export const LIT_TIME = 0.8; // seconds a ring glows after a ball lands in it

// Bell tower
export const BELL_SCORE = 300;
export const BELL_BONUS = 100;
export const TIERS = [
  { name: 'WIMP', from: 0 },
  { name: 'NOT BAD', from: 100 },
  { name: 'STRONG', from: 200 },
  { name: 'HERCULES', from: BELL_SCORE },
] as const;
export const PUCK_EASE = 3; // per second
export const BELL_SWING = 1.2; // seconds the bell swings after it rings
export const FIREWORKS = 5; // staggered firework bursts when the bell rings
export const FIREWORK_STAGGER = 0.18; // seconds between them

// Camera (pinhole, fixed height, looking down the lane)
export const FOCAL = 1200;
export const CAM_DIST = 120; // camera sits this far behind camZ
export const CAM_H = 40; // camera height; a point at y = CAM_H projects onto the horizon
export const HORIZON_Y = 120; // screen y of the horizon
export const NEAR_DEPTH = 10; // points closer than this to the camera are not drawn
export const CAMERA_RIDE = 0.5; // camZ eases towards this share of the ball's z
export const CAMERA_EASE = 4; // per second

// Flick
export const FLICK_WINDOW_MS = 100; // only the last 100 ms of the drag count
export const FLICK_MIN_PX = 12; // a smaller upward drag is not a flick
export const FLICK_Z_SCALE = 0.15; // canvas px/s upward → vz
export const FLICK_X_SCALE = 0.05; // canvas px/s sideways → vx
export const MIN_VZ = 150;
export const MAX_VZ = 380;
export const MAX_VX = 60;

// Effects
export const LAND_STAGGER = 0.12; // landing effects start within this many seconds, staggered

// Mute button, top right
export const MUTE_BUTTON = { x: WIDTH - 44, y: 12, size: 32 } as const;
```

Two numbers fall out of these and are worth knowing when tuning:

- A ball needs `vz ≥ √(RAMP_MIN_SPEED² + 2 · LANE_FRICTION · (RAMP_Z − BALL_START_Z))` = **180** at
  the start to hop. Anything slower is "Too soft!".
- At `camZ = 0` the board's foot projects to screen y ≈ 224 and its top to y ≈ 80, with the lane
  about 157 px wide there. With the camera ridden in (`camZ ≈ 190`) the foot is at y ≈ 298 and the
  top at y ≈ 57: the board grows by about 70%.

## State Shape

```ts
export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  airborne: boolean; // false while rolling on the lane, true after the hop
  spin: number; // radians, for the highlight; grows with distance rolled
}

export type RollEvent =
  | { type: 'hop' }
  | { type: 'rail' } // a side rail or the back wall
  | { type: 'land'; points: number; hot: boolean } // points = the ring's value, before ×2
  | { type: 'gutter'; reason: 'soft' | 'miss' }
  | { type: 'bell' }
  | { type: 'over' };

export interface RollAndRingState {
  ball: Ball | null; // the ball on the lane, or null when the next one is ready
  ballsLeft: number;
  score: number;
  phase: 'playing' | 'over';
  hot: number; // the hot ring's points, one of HOT_CHOICES
  hotTimer: number; // counts down from HOT_INTERVAL
  lit: number[]; // per HOT_CHOICES index, seconds of glow left
  bellRung: boolean;
  bellSwing: number; // counts down from BELL_SWING after the bell rings
  puck: number; // 0..1, eases towards towerHeight(score)
  camZ: number;
  time: number; // seconds since the round began, for bulbs and pulses
  reducedMotion: boolean;
  effects: Effects;
  events: RollEvent[]; // drained by start() into sfx every frame
}
```

## Pure Functions

### The 3D model

#### project(x, y, z, camZ): { sx, sy, scale } | null

```ts
const depth = z - camZ + CAM_DIST;
if (depth < NEAR_DEPTH) return null;
const scale = FOCAL / depth;
return { sx: WIDTH / 2 + x * scale, sy: HORIZON_Y + (CAM_H - y) * scale, scale };
```

#### surfaceY(z): number

The height of the surface under the ball.

| z                                | surfaceY                                        |
| -------------------------------- | ----------------------------------------------- |
| `z < RAMP_Z - RAMP_LEN`          | `0` (flat lane)                                 |
| `RAMP_Z - RAMP_LEN ≤ z < RAMP_Z` | `(z - (RAMP_Z - RAMP_LEN)) / RAMP_LEN * RAMP_H` |
| `RAMP_Z ≤ z < BOARD_Z`           | `0` (the well)                                  |
| `BOARD_Z ≤ z`                    | `(min(z, BACK_Z) - BOARD_Z) * tan(BOARD_TILT)`  |

#### boardLocal(x, z): { u, v }

```ts
return { u: x, v: (z - BOARD_Z) / Math.cos(BOARD_TILT) };
```

#### boardPoint(u, v): { x, y, z }

The inverse, used to draw the rings: `{ x: u, y: v * sin(BOARD_TILT), z: BOARD_Z + v * cos(BOARD_TILT) }`.

#### ringAt(u, v): number

Checks the pockets first, then the rings from the inside out; returns 0 for the gutter.

```ts
for (const p of POCKETS) if (Math.hypot(u - p.u, v - p.v) <= POCKET_R) return POCKET_POINTS;
const d = Math.hypot(u, v - RING_V);
for (const ring of RINGS) if (d <= ring.radius) return ring.points;
return 0;
```

#### laneXFromScreen(px): number

Where a press at canvas x `px` puts the ball, using the resting camera (`camZ = 0`) at
`BALL_START_Z`, clamped to `[-LANE_HALF, LANE_HALF]`:

```ts
const scale = FOCAL / (BALL_START_Z + CAM_DIST); // ≈ 8.57
return clamp((px - WIDTH / 2) / scale, -LANE_HALF, LANE_HALF);
```

A press at `px = 580` starts the ball at `x = 21`, in line with the right pocket.

#### cameraTarget(state): number

```ts
if (state.reducedMotion || !state.ball) return 0;
return CAMERA_RIDE * state.ball.z;
```

The ball is always in front of the camera, since `ball.z - CAMERA_RIDE * ball.z + CAM_DIST > NEAR_DEPTH`.

### Flick input

#### flickToVelocity(samples: { x, y, t }[]): { vx, vz } | null

`x` and `y` are canvas pixels, `t` is milliseconds.

```ts
if (samples.length < 2) return null;
const last = samples[samples.length - 1];
const recent = samples.filter((s) => s.t >= last.t - FLICK_WINDOW_MS);
const first = recent[0];
const seconds = (last.t - first.t) / 1000;
const up = first.y - last.y; // screen y grows downward
if (seconds <= 0 || up < FLICK_MIN_PX) return null; // downward, sideways or tiny
return {
  vx: clamp(((last.x - first.x) / seconds) * FLICK_X_SCALE, -MAX_VX, MAX_VX),
  vz: clamp((up / seconds) * FLICK_Z_SCALE, MIN_VZ, MAX_VZ),
};
```

A `null` uses no ball. A weak flick that does count is clamped to `MIN_VZ` and ends as "Too soft!".

### The round

#### createState(options: { reducedMotion?: boolean; random?: Random } = {})

```ts
{ ball: null, ballsLeft: BALLS, score: 0, phase: 'playing',
  hot: pickHot(0, random), hotTimer: HOT_INTERVAL, lit: HOT_CHOICES.map(() => 0),
  bellRung: false, bellSwing: 0, puck: 0, camZ: 0, time: 0,
  reducedMotion, effects: createEffects(), events: [] }
```

#### pickHot(previous, random): number

```ts
const options = HOT_CHOICES.filter((p) => p !== previous);
return options[Math.floor(random() * options.length)];
```

Never returns `previous`.

#### roll(state, startX, vx, vz): boolean

Returns `false` without changing state if `phase !== 'playing'`, `ball !== null` or
`ballsLeft === 0`. Otherwise puts a new ball on the lane at
`{ x: clamp(startX, -LANE_HALF, LANE_HALF), y: 0, z: BALL_START_Z }` with `vx` clamped to
`±MAX_VX`, `vz` clamped to `[MIN_VZ, MAX_VZ]`, `vy: 0`, `airborne: false`, `spin: 0`, decrements
`ballsLeft` and returns `true`.

#### scoreLanding(state, points, random)

Called by `step` when the ball comes to rest in a ring or pocket.

```ts
const hot = points === state.hot;
const awarded = hot ? points * HOT_MULTIPLIER : points;
state.score += awarded;
state.lit[HOT_CHOICES.indexOf(points)] = LIT_TIME;
state.events.push({ type: 'land', points, hot });
if (!state.bellRung && state.score >= BELL_SCORE) {
  state.bellRung = true;
  state.score += BELL_BONUS;
  state.bellSwing = BELL_SWING;
  state.events.push({ type: 'bell' });
  // fireworks: see ringBell
}
```

#### tierFor(score): string

The `name` of the last entry in `TIERS` whose `from ≤ score`.

#### towerHeight(score): number

`Math.min(score / BELL_SCORE, 1)`.

### step(state, dt, random)

Runs every frame. Pure except for mutations on `state`.

**1 · Clock.** `state.time += dt`. Count `bellSwing` and every `lit` entry down by `dt`, not
below 0.

**2 · Hot ring.** While `phase === 'playing'`: `hotTimer -= dt`; when it reaches ≤ 0,
`hot = pickHot(hot, random)` and `hotTimer += HOT_INTERVAL`.

**3 · Physics.** If there is a ball, split `dt` into `n = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-9))`
equal substeps of `h = dt / n`, and run each in this order until the ball is resolved:

- Rolling (`!airborne`):
  1. `vz -= LANE_FRICTION * h`. If `vz ≤ 0`: gutter, reason `'soft'`.
  2. `x += vx * h`, `z += vz * h`, `spin += (vz * h) / BALL_R`.
  3. Side rails: if `|x| > LANE_HALF`, set `x = sign(x) * LANE_HALF`,
     `vx = -vx * RAIL_RESTITUTION`, push `{ type: 'rail' }`.
  4. `y = surfaceY(z)`.
  5. If `z ≥ RAMP_Z`: if `vz < RAMP_MIN_SPEED`, gutter, reason `'soft'`. Otherwise
     `airborne = true`, `vy = vz * RAMP_LIFT`, `y = RAMP_H`, push `{ type: 'hop' }`, and puff dust at
     the lip (see Effects).
- Airborne:
  1. `vy -= GRAVITY * h`.
  2. `x += vx * h`, `z += vz * h`, `y += vy * h`.
  3. Side rails, as above.
  4. Back wall: if `z > BACK_Z - BALL_R`, set `z = BACK_Z - BALL_R`,
     `vz = -vz * BACK_RESTITUTION`, push `{ type: 'rail' }`. This drops an overshoot back onto the
     board instead of making it an automatic zero.
  5. Landing: if `vy < 0 && y ≤ surfaceY(z)`: if `z < BOARD_Z`, gutter, reason `'miss'`.
     Otherwise `const { u, v } = boardLocal(x, z)` and `points = ringAt(u, v)`; 0 is a gutter,
     reason `'miss'`, else `scoreLanding(state, points, random)`.

A gutter pushes `{ type: 'gutter', reason }`. Landing and gutter both set `state.ball = null`, which
makes the next ball ready at once.

**4 · Trail.** If a ball is still on the lane, `addTrail` at its projected position with
`count: 2`, colours `[colors.stripeB, colors.muted]`, and `vx`, `vy` set to the change in its
projected position over this step divided by `dt`.

**5 · Camera.** `camZ += (cameraTarget(state) - camZ) * Math.min(1, CAMERA_EASE * dt)`.

**6 · Puck.** `puck += (towerHeight(score) - puck) * Math.min(1, PUCK_EASE * dt)`.

**7 · Effects.** `stepEffects(state.effects, dt)`.

**8 · Game over.** If `phase === 'playing' && ballsLeft === 0 && ball === null`:
`phase = 'over'`, push `{ type: 'over' }`.

#### simulateRoll(startX, vx, vz, random = () => 0.5): number

Builds a state with `createState({ random })`, calls `roll`, then calls `step(state, 1 / 60, random)`
until `state.ball === null` (at most 600 frames). Returns the `points` of the `land` event, or 0 for a
gutter. With `dt = 1 / 60` each frame is exactly 4 substeps of `1 / 240`, which is what the fixture
table below was computed with.

### Effects

All positions are screen positions: `step` projects the world point with `project(…, state.camZ)`
at the moment the effect starts. Every delay is `random() * LAND_STAGGER`. When `reducedMotion` is
set, no `addShake` call is made.

- **Dust at the lip** (on `hop`): `addBurst` at the lip, `count: 10`, `speed: 80`, colours
  `[colors.muted, colors.wood]`, `life: 0.4`.
- **Landing** (in `scoreLanding`), with `awarded` the points scored:

  ```ts
  addBurst(
    effects,
    { x, y, count: 24, speed: 260, colors: [ringColor, colors.text], delay: delay() },
    random,
  );
  addRing(effects, { x, y, maxRadius: 60, color: ringColor, delay: delay() });
  addFloatingText(effects, { x, y: y - 12, text: `+${awarded}`, color: ringColor, delay: delay() });
  addShake(effects, { strength: 6, delay: delay() });
  addFlash(effects, { color: ringColor, alpha: 0.18, delay: delay() });
  if (hot)
    addFloatingText(effects, {
      x,
      y: y - 40,
      text: '×2 HOT!',
      color: colors.accent,
      rise: 90,
      delay: delay(),
    });
  ```

  On a 100, add confetti: `addBurst` with `count: 60`, `speed: 420` and colours
  `[colors.stripeA, colors.stripeB, colors.accent, colors.water, colors.danger, colors.text]`, and
  `addShake` strength 12.

- **Gutter**: a muted puff, `addBurst` with `count: 8`, `speed: 60`, colours `[colors.muted]`, and
  `addFloatingText` of `'Too soft!'` (reason `'soft'`) or `'Gutter'` (reason `'miss'`) in
  `colors.muted`. No shake, no flash.
- **Bell** (`ringBell(state, random)`, called from `scoreLanding`): `FIREWORKS` bursts above the
  tower, burst `i` with `delay: i * FIREWORK_STAGGER`, `count: 40`, `speed: 340`, colours
  `[colors.accent, colors.stripeA, colors.water, colors.text]`; an `addRing` in `colors.accent` at
  the bell; `addFlash` in `colors.accent` with `alpha: 0.35`; `addFloatingText` of
  `` `DING! +${BELL_BONUS}` `` in `colors.accent`; `addShake` strength 14.

### Ring colours

`ringColor(points)`: 10 `colors.muted`, 20 `colors.water`, 30 `colors.stripeB`, 40
`colors.stripeA`, 50 `colors.accent`, 100 `colors.danger`.

## Input Model (inside start())

```ts
let samples: { x: number; y: number; t: number }[] = [];
let pressing = false;
let pressX = 0; // lane x of the press: where the ball will start
let aimX = 0; // lane x under the pointer, for the ghost ball

const onDown = (e: PointerEvent) => {
  sfx.unlock(); // the AudioContext is created here, on the first press
  const p = toCanvas(e); // same pattern as water-cannon
  if (isMuteButton(p.x, p.y)) return void sfx.toggleMute();
  if (state.phase === 'over') {
    state = createState({ reducedMotion });
    scoreRecorded = false;
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  pressing = true;
  pressX = laneXFromScreen(p.x);
  samples = [{ ...p, t: e.timeStamp }];
};

const onMove = (e: PointerEvent) => {
  const p = toCanvas(e);
  aimX = laneXFromScreen(p.x);
  if (pressing) samples.push({ ...p, t: e.timeStamp });
};

const onUp = (e: PointerEvent) => {
  if (!pressing) return;
  pressing = false;
  samples.push({ ...toCanvas(e), t: e.timeStamp });
  const v = flickToVelocity(samples);
  if (v) roll(state, pressX, v.vx, v.vz);
};

const onCancel = () => (pressing = false);

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'm' || e.key === 'M') sfx.toggleMute();
};
```

`isMuteButton(x, y)` is a pure exported function: true inside the `MUTE_BUTTON` square.

Register `pointerdown`, `pointermove`, `pointerup` and `pointercancel` on the canvas, and `keydown`
on `window`. `start` sets `canvas.style.touchAction = 'none'` so a flick on a touch screen doesn't
scroll the page, and puts back the old value on cleanup.

`reducedMotion` is read once in `start`:
`window.matchMedia('(prefers-reduced-motion: reduce)').matches`. Nothing else reads it.

## Sound (sfx.ts)

All sounds are made in code with WebAudio. No audio files and no new dependencies.

### Pure recipes

```ts
export const CHIME_BASE = 523.25; // C5
export const CHIME_STEPS: Record<number, number> = { 10: 0, 20: 2, 30: 4, 40: 7, 50: 9, 100: 12 };
export const BELL_BASE = 660;
export const BELL_RATIOS = [1, 2, 2.76, 5.4, 8.9]; // inharmonic, like a struck bell
export const BELL_GAINS = [1, 0.6, 0.45, 0.25, 0.15];
export const BELL_DECAY = 2.5; // seconds for the fundamental
export const ROLL_MAX_GAIN = 0.25;
export const ARPEGGIO_STEPS = [0, 4, 7, 12]; // game over: C E G C
```

- `chimeFrequency(points)`: `CHIME_BASE * 2 ** (CHIME_STEPS[points] / 12)`, or `CHIME_BASE` for any
  other value. The pitch rises with the points; a 100 is an octave above a 10.
- `bellPartials(base)`: one `{ frequency, gain, decay }` per ratio:
  `{ frequency: base * BELL_RATIOS[i], gain: BELL_GAINS[i], decay: BELL_DECAY / Math.sqrt(BELL_RATIOS[i]) }`.
  Higher partials die away faster.
- `rollGain(speed, fullSpeed)`: `ROLL_MAX_GAIN * clamp(speed / fullSpeed, 0, 1)`. `start` passes
  `MAX_VZ` as `fullSpeed`.

### createSfx(): Sfx

```ts
export interface Sfx {
  unlock(): void; // creates the AudioContext on first call, resumes it after that
  play(event: RollEvent): void;
  roll(speed: number): void; // the rolling rumble's volume; 0 when no ball is rolling
  toggleMute(): boolean; // returns the new muted state
  readonly muted: boolean;
  close(): void; // closes the AudioContext
}
```

- `createSfx()` builds nothing: the `AudioContext` is created in `unlock()`, which `start` calls on
  the first `pointerdown`, to satisfy browser autoplay rules. If the browser has no `AudioContext`,
  every method does nothing.
- `sfx.ts` imports only the `RollEvent` type from `game.ts` (`import type`), so there is no runtime
  import cycle, and `game.test.ts` never builds audio.
- Every sound goes through one master `GainNode`; muting sets its gain to 0.
- Mute is a module-level `let sessionMuted = false` in `sfx.ts`: it lasts for the session (across
  rounds and booth visits) but not a reload. House rule 2 means no game touches local storage.

| Sound          | When                           | Recipe                                                                                                   |
| -------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Rolling rumble | every frame, `sfx.roll(speed)` | looping 1 s white-noise buffer → lowpass 200 + speed Hz → gain `rollGain(speed, MAX_VZ)`, smoothed 50 ms |
| Ramp thunk     | `hop`                          | sine 120 Hz sliding to 60 Hz over 0.12 s, gain 0.5 decaying                                              |
| Rail clack     | `rail`                         | 40 ms noise burst through a 2000 Hz highpass                                                             |
| Landing        | `land`                         | the rail clack, then a triangle chime at `chimeFrequency(points)` decaying over 0.6 s                    |
| Hot sparkle    | `land` with `hot`              | four sine blips at `chimeFrequency(points)` × 2, 2.5, 3, 4, 50 ms apart                                  |
| Womp           | `gutter`                       | sawtooth 220 Hz sliding to 110 Hz over 0.4 s through a lowpass                                           |
| Bell           | `bell`                         | one sine per `bellPartials(BELL_BASE)` entry, each decaying over its `decay`                             |
| Game over      | `over`                         | `CHIME_BASE * 2 ** (step / 12)` for each of `ARPEGGIO_STEPS`, triangle, 0.12 s apart                     |

Each frame `start` drains the events: `for (const e of state.events) sfx.play(e); state.events.length = 0;`,
then calls `sfx.roll(state.ball && !state.ball.airborne ? state.ball.vz : 0)`.

## Draw Function

`draw(ctx, state, aimX, pressing, muted)`: called every frame, after `step`. Every 3D point goes
through `project(…, state.camZ)`, and anything that returns `null` is skipped; the lane is drawn from
`z = max(0, camZ - CAM_DIST + NEAR_DEPTH)` so its near edge never crosses the camera.

**1 · Background and shake.** Fill `colors.background`. Take `shakeOffset(state.effects)`,
`ctx.save()` and `ctx.translate(shake.x, shake.y)`. Everything up to the HUD draws inside the shake.

**2 · Cabinet.** The side walls as two quads from the lane's near edge to `BACK_Z`, filled
`colors.surface`.

**3 · Lane.** A quad from the near edge to `RAMP_Z`, filled `colors.wood`, with a few lighter boards
drawn as lines in `colors.muted` at low alpha.

**4 · Marquee bulbs.** Small circles along both lane edges every 20 units of z, radius `2 * scale`.
Bulb `i` is lit when `(i + Math.floor(state.time * 8)) % 3 === 0`: lit bulbs are `colors.accent`
with `shadowBlur` 10, the rest `colors.muted`. The chase runs towards the board.

**5 · Ramp, well and board.** The ramp lip as a quad from `RAMP_Z - RAMP_LEN` to `RAMP_Z` using
`surfaceY`, the well as a dark `colors.background` quad, then the board from `BOARD_Z` to `BACK_Z`
filled `colors.surface`.

**6 · Rings and pockets.** Each ring is 32 points around its circle on the board, `boardPoint(u, v)`
then `project`, stroked as a closed path. Neon: `ctx.shadowColor = ringColor(points)`,
`ctx.shadowBlur = 12 + 20 * (lit / LIT_TIME)`, `lineWidth = 3 * scale / 2`. The hot ring (both
pockets for 100) pulses: `lineWidth` grows by `2 * (1 + Math.sin(state.time * 10))` and its colour
is `colors.accent`. Pockets are filled `colors.background` circles with a `colors.danger` rim, and
each ring's points value sits just below it in `canvasFont('small', 'bold')`.

**7 · Ball shadow.** An ellipse on the surface under the ball at `(x, surfaceY(z), z)`, radius
`BALL_R * scale / (1 + (y - surfaceY(z)) / 20)`, filled `colors.background` at alpha 0.5. It shrinks
as the ball rises.

**8 · Effects layer.** `drawEffects(ctx, state.effects)`.

**9 · Ball.** A circle of radius `BALL_R * scale` at the projected ball, filled `colors.stripeB` and
stroked `colors.muted`, with a highlight arc in `colors.text` at angle `ball.spin`. When there is no
ball and `phase === 'playing'`, a ghost ball at alpha 0.4 sits at `(aimX, 0, BALL_START_Z)` with
"Flick up to roll" under it in `canvasFont('small')`, `colors.muted`.

**10 · Bell tower.** Drawn flat (2D) at the right of the booth, `x = WIDTH - 70`, from `y = 80` up to
`y = 440`: a `colors.wood` column, the four tier names at their `from / BELL_SCORE` heights in
`canvasFont('small')` (the current tier in `colors.accent`, the others `colors.muted`), a puck at
`towerHeight` given by `state.puck`, and the bell at the top in `colors.accent`, rotated by
`0.4 * Math.sin(state.time * 20) * (bellSwing / BELL_SWING)` while it swings.

**11 · HUD.** `ctx.restore()` first (outside the shake). Then in `canvasFont('body', 'bold')`,
`colors.text`:

```ts
ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
ctx.fillText(`Balls ${state.ballsLeft}/${BALLS}`, WIDTH - 110, HEIGHT - 20);
```

and the mute button: a speaker drawn with paths in the `MUTE_BUTTON` square, `colors.text`, with a
`colors.danger` slash across it when `muted`.

**12 · Flash.** `drawFlash(ctx, state.effects, WIDTH, HEIGHT)`.

**13 · Game over overlay.** Same pattern as water-cannon: `colors.background` at 80% alpha, the
final score as the title in `colors.accent` (`canvasFont('title', 'bold')`), the tier under it, and
"Click to play again" in `colors.text`.

## Scoring Reference

| Event                            | Points                   |
| -------------------------------- | ------------------------ |
| 10 ring                          | 10                       |
| 20 ring                          | 20                       |
| 30 ring                          | 30                       |
| 40 ring                          | 40                       |
| 50 ring (bullseye)               | 50                       |
| Corner pocket                    | 100                      |
| Any of the above while it's hot  | × 2                      |
| Score first reaches `BELL_SCORE` | +100 bonus, once a round |
| Gutter or "Too soft!"            | 0                        |

**No miss penalty.** A gutter scores nothing and costs nothing beyond the ball.

**Perfect game.** 9 balls, each in a hot pocket: 9 × 100 × 2 + 100 = **1900**. Without the hot ring:
9 × 100 + 100 = **1000**.

**Tiers.** WIMP below 100, NOT BAD from 100, STRONG from 200, HERCULES from 300 (the bell).

### Flick → ring fixtures

From a scratch simulation of the constants and the step order above, at `dt = 1 / 60` (four 1/240 s
substeps a frame). The margin is how far the landing point is from the nearest ring or pocket edge,
so each fixture stays put under small rounding changes. Each starts at `BALL_START_Z`.

| startX | vx  | vz  | Lands at (u, v) | Margin | Ring | Events (in order)  |
| ------ | --- | --- | --------------- | ------ | ---- | ------------------ |
| 0      | 0   | 150 | at the lip      |        | 0    | gutter `soft`      |
| 0      | 0   | 175 | at the lip      |        | 0    | gutter `soft`      |
| 0      | 0   | 195 | (0, 13.0)       | 5.0    | 10   | hop, land          |
| 0      | 0   | 240 | (0, 27.8)       | 2.2    | 20   | hop, land          |
| 0      | 0   | 260 | (0, 34.0)       | 3.0    | 30   | hop, land          |
| 0      | 0   | 282 | (0, 40.3)       | 3.3    | 40   | hop, land          |
| 0      | 0   | 300 | (0, 52.0)       | 4.0    | 50   | hop, land          |
| 0      | 0   | 325 | (0, 67.4)       | 2.6    | 30   | hop, land          |
| 0      | 0   | 345 | (0, 84.0)       | 6.0    | 10   | hop, land          |
| 0      | 0   | 380 | (0, 75.5)       | 2.5    | 20   | hop, rail, land    |
| 21     | 0   | 340 | (21, 79.6)      | 5.6    | 100  | hop, land          |
| -21    | 0   | 340 | (-21, 79.6)     | 5.6    | 100  | hop, land          |
| 10     | 0   | 300 | (10, 52.0)      | 2.8    | 40   | hop, land          |
| 0      | 50  | 300 | (3.3, 52.0)     | 2.1    | 50   | rail, hop, land    |
| 0      | -50 | 300 | (-3.3, 52.0)    | 2.1    | 50   | rail, hop, land    |
| 26     | 0   | 195 | (26, 13.0)      | 3.2    | 0    | hop, gutter `miss` |
| -26    | 0   | 195 | (-26, 13.0)     | 3.2    | 0    | hop, gutter `miss` |

What the table shows: straight rolls sweep 10 → 50 between `vz` 195 and 300 and back down past it;
the max-speed roll (380) bounces off the back wall and still scores; a straight roll from `x = ±21`
at 340 drops into a pocket; a ±50 bank off a rail comes back to the bullseye; and the bottom corners
of the board, outside the 10 ring, are the gutter.

## Tests

### game.test.ts

Use Vitest. No DOM, no canvas, no audio. Use a fixed `random = () => 0.5` as Pop & Topple's tests
do, and a stepped sequence where a test needs different values.

| Test                                    | What to assert                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| project: horizon                        | A point at `y = CAM_H` projects to `sy === HORIZON_Y` at any z.                                                    |
| project: centre line                    | A point at `x = 0` projects to `sx === WIDTH / 2`.                                                                 |
| project: perspective                    | Doubling the depth halves `scale`.                                                                                 |
| project: behind the camera              | Returns `null` when `z - camZ + CAM_DIST < NEAR_DEPTH`.                                                            |
| project: camera ride                    | The same board point has a larger `scale` at `camZ = 190` than at `camZ = 0`.                                      |
| surfaceY: lane, lip, well, board        | 0 at `z = 100`; `RAMP_H / 2` half way up the lip; 0 in the well; `tan(BOARD_TILT) * 10` at `BOARD_Z + 10`.         |
| surfaceY: past the back wall            | Same as at `BACK_Z`.                                                                                               |
| boardLocal / boardPoint                 | `boardLocal` of `boardPoint(u, v)` returns `(u, v)`.                                                               |
| ringAt: each ring                       | `(0, RING_V)` → 50; points just inside each radius give its ring's value.                                          |
| ringAt: pockets first                   | Each pocket centre → 100, though it is also inside the 10 ring.                                                    |
| ringAt: gutter                          | A bottom corner of the board, `(LANE_HALF, 5)`, → 0.                                                               |
| laneXFromScreen                         | `WIDTH / 2` → 0; `580` → 21 (to 1 decimal); far left and right clamp to `∓LANE_HALF`.                              |
| flickToVelocity: straight up            | `[(400, 450, 0), (400, 410, 20)]` → `{ vx: 0, vz: 300 }`.                                                          |
| flickToVelocity: clamps                 | `[(400, 450, 0), (400, 350, 10)]` → `vz === MAX_VZ`; a slow upward drag → `vz === MIN_VZ`; vx clamps to `±MAX_VX`. |
| flickToVelocity: window                 | `[(400, 480, 0), (400, 460, 200), (400, 420, 220)]` uses only the last two samples → `vz === 300`.                 |
| flickToVelocity: not a flick            | Downward, tiny (< `FLICK_MIN_PX`) and single-sample drags return `null`.                                           |
| createState                             | `ballsLeft === BALLS`, `score === 0`, `phase === 'playing'`, `ball === null`, `hot` is one of `HOT_CHOICES`.       |
| pickHot: never repeats                  | For every choice and many random values, `pickHot(p, random) !== p`, and the result is in `HOT_CHOICES`.           |
| roll: puts a ball on the lane           | Returns true, `ball` is set at `BALL_START_Z`, `ballsLeft === BALLS - 1`.                                          |
| roll: one ball at a time                | A second `roll` while a ball is on the lane returns false and changes nothing.                                     |
| roll: clamps                            | `startX` clamps to `±LANE_HALF`, `vz` to `[MIN_VZ, MAX_VZ]`, `vx` to `±MAX_VX`.                                    |
| roll: refuses when over or out of balls | Returns false when `phase === 'over'` or `ballsLeft === 0`.                                                        |
| step: friction                          | After one rolling substep, `vz` dropped by `LANE_FRICTION * SUBSTEP`.                                              |
| step: rail bounce                       | A ball past `LANE_HALF` is put back on it with `vx` flipped and scaled by `RAIL_RESTITUTION`; a `rail` event.      |
| step: hop                               | A ball crossing `RAMP_Z` above `RAMP_MIN_SPEED` is airborne with `vy === vz * RAMP_LIFT`; a `hop` event.           |
| step: too soft                          | A ball crossing `RAMP_Z` below `RAMP_MIN_SPEED` ends with `{ type: 'gutter', reason: 'soft' }`, ball null.         |
| step: back wall                         | An airborne ball past `BACK_Z - BALL_R` has `vz` flipped and scaled by `BACK_RESTITUTION`.                         |
| step: hot ring changes                  | After `HOT_INTERVAL` seconds, `hot` has changed and `hotTimer` is back in `(0, HOT_INTERVAL]`.                     |
| scoreLanding: plain                     | Adds the ring's points, sets its `lit`, pushes `{ type: 'land', points, hot: false }`.                             |
| scoreLanding: hot                       | On the hot ring, adds `points * HOT_MULTIPLIER` and the event has `hot: true`.                                     |
| scoreLanding: bell                      | Crossing `BELL_SCORE` adds `BELL_BONUS`, sets `bellRung`, pushes a `bell` event after the `land` event.            |
| scoreLanding: bell once                 | Further landings after the bell add no second bonus and no second `bell` event.                                    |
| scoreLanding: reduced motion            | With `reducedMotion`, a landing adds no shake to `effects.shakes`.                                                 |
| step: game over                         | `phase` becomes `'over'` and an `over` event is pushed once, when the last ball resolves. Not before.              |
| simulateRoll: fixtures                  | Every row of the flick → ring fixture table returns its ring (`it.each`).                                          |
| cameraTarget                            | 0 with no ball; `CAMERA_RIDE * ball.z` with a ball; 0 with `reducedMotion`.                                        |
| step: camera eases                      | With a ball far down the lane, `camZ` moves towards `cameraTarget` without passing it.                             |
| tierFor                                 | 0 → WIMP, 99 → WIMP, 100 → NOT BAD, 200 → STRONG, 300 → HERCULES.                                                  |
| towerHeight                             | 0 → 0, 150 → 0.5, 1000 → 1.                                                                                        |
| isMuteButton                            | True at the button's centre, false at the canvas centre.                                                           |

### sfx.test.ts

| Test                    | What to assert                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| chimeFrequency: base    | `chimeFrequency(10) === CHIME_BASE`.                                                                   |
| chimeFrequency: rises   | Strictly increasing over 10, 20, 30, 40, 50, 100; `chimeFrequency(100) === 2 * CHIME_BASE` (close to). |
| chimeFrequency: unknown | `chimeFrequency(0) === CHIME_BASE`.                                                                    |
| bellPartials: ratios    | 5 partials; frequencies are `base` × 1, 2, 2.76, 5.4, 8.9.                                             |
| bellPartials: decay     | The fundamental has gain 1 and decay `BELL_DECAY`; gains and decays both fall as the ratio rises.      |
| rollGain                | 0 at speed 0 and below; `ROLL_MAX_GAIN` at and above `fullSpeed`; half way at half speed.              |
| createSfx: no audio yet | `createSfx()` runs in Node without an `AudioContext`, and every method is a safe no-op.                |

## README.md Contents

```md
# Roll & Ring

Flick the ball up the lane, hit the hot ring, and ring the bell.

## How to play

- Press on the lane where you want the ball to start, then flick up and let go. The faster the
  flick, the further the ball goes. Flick a little sideways to bank it off a rail.
- The ball rolls down the lane, hops the ramp and lands on the board. A flick that is too gentle
  doesn't make the ramp: "Too soft!"
- Every few seconds one ring, or both corner pockets, lights up. Land in it for double points.
- The tower beside the lane shows your score. Reach 300 to ring the bell for a 100-point bonus.
- You have 9 balls, one at a time. Click on the game-over screen to play again.
- Press M, or click the speaker in the top right, to mute. Mute lasts until you reload the page.

## Scoring

| Target         | Points                          |
| -------------- | ------------------------------- |
| Rings          | 10, 20, 30, 40, 50 (the centre) |
| Corner pockets | 100                             |
| Hot ring       | × 2                             |
| Ring the bell  | +100, once a round              |
| Gutter         | 0                               |

Your final score is saved to the carnival's score board when the game ends.

## Sound

Every sound is made in code with WebAudio, and starts after your first click.

## Files

- `game.ts`: the 3D model, physics, scoring and the `rollAndRing` CarnivalGame export.
- `sfx.ts`: the sound recipes and `createSfx`.
- `game.test.ts`, `sfx.test.ts`: tests for the game logic and the sound recipes.
- Effects are imported from `../water-cannon/effects` (shared).
```

## House Rules Checklist

1. **Registers on the midway.** The folder is `src/games/roll-and-ring/`, `game.ts` has
   `rollAndRing` as its default export, and `rollAndRing.id === 'roll-and-ring'`.
2. **Scores through the shared module.** `recordScore(rollAndRing.id, state.score)` exactly once per
   round, in the animation loop, guarded by a `scoreRecorded` flag. No local storage anywhere: the
   mute setting is a module variable that lasts for the session only.
3. **Draws with the theme.** Every colour comes from `theme.colors` and every font from
   `canvasFont()`. No hex colours and no font strings in `game.ts` or `sfx.ts`.
4. **Logic testable without a browser.** `project`, `surfaceY`, `boardLocal`, `boardPoint`,
   `ringAt`, `laneXFromScreen`, `flickToVelocity`, `createState`, `pickHot`, `roll`, `step`,
   `scoreLanding`, `simulateRoll`, `cameraTarget`, `tierFor`, `towerHeight`, `isMuteButton` and the
   sound recipes are plain exported functions with tests. Sounds are events on `state.events`, so
   `step` never touches audio. Only `start` touches the canvas, the DOM, `matchMedia`, WebAudio
   (through `createSfx`) and `requestAnimationFrame`.
5. **`start` cleans up.** The returned function cancels the animation frame, removes the four
   pointer listeners and the `keydown` listener, puts back `touchAction`, and calls `sfx.close()`.
6. **Has a README** that says how to play, how scoring works and how to mute, and matches the code.
7. **One game per change.** Everything is inside `src/games/roll-and-ring/`. No changes to
   `src/midway/`, `src/carnival/`, `src/games/index.ts` or `src/games/water-cannon/effects.ts`. No new
   npm dependencies.

Before the PR: `npm run format`, then `npm run check`.

## Design Decisions

| Decision                                     | Rationale                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Skee-Ball core, hot ring and bell as extras  | Skee-Ball gives the 3D and the skill, the hot ring adds variety and timing, the bell gives every round a goal. Each extra is one small mechanic. |
| Flick input                                  | A third distinct input: Water Cannon is click, Pop & Topple is hold to charge.                                                                   |
| Real perspective with a pinhole camera       | `project` is one line of maths and fully testable; plain 2D canvas keeps it fast on slow laptops.                                                |
| Score where the ball first lands             | No rolling on the board and no hole physics: the landing point decides the ring, so `simulateRoll` and the fixture table stay simple and exact.  |
| Back-wall bounce                             | Without it the hardest flicks would be an automatic zero; with it a max-speed roll drops back onto the board.                                    |
| Fixed substep of 1/240 s                     | Keeps the physics the same at any frame rate, and makes `simulateRoll` match the fixture table.                                                  |
| One ball on the lane at a time               | The camera rides one ball. Several balls are under Won't.                                                                                        |
| Next ball ready as soon as the last resolves | Keeps the rhythm fast; the camera eases home while you line up the next flick.                                                                   |
| Press position uses the resting camera       | `laneXFromScreen` assumes `camZ = 0`, so it stays a pure function of the press. The camera is home within a moment of each ball scoring.         |
| Effects in screen space                      | `effects.ts` is 2D and used as it is. Landing effects start at the projected landing point; as the camera eases back they stay where they burst. |
| Hot 100 lights both pockets                  | Both pockets are worth the same, so they share one hot slot; `HOT_CHOICES` stays a list of point values.                                         |
| Bell bonus on top of crossing `BELL_SCORE`   | The bonus is added after the crossing check, so it can't ring the bell by itself, and `bellRung` makes it once a round.                          |
| Sound events instead of calls in `step`      | `step` stays pure; tests check the events, and `start` drains them into `sfx`.                                                                   |
| AudioContext created on the first press      | Browsers block audio until the person interacts with the page.                                                                                   |
| Session-only mute                            | House rule 2: no game touches local storage.                                                                                                     |
| Reduced motion turns off shake and the ride  | Read once in `start` and kept in the state, so a replay keeps it and the pure functions can see it.                                              |
| Import effects from water-cannon             | Pop & Topple does the same. Moving `effects.ts` into `src/carnival/` would be its own change (house rule 7).                                     |

## Won't (this spec)

- A keyboard-only control scheme.
- Persisting the mute setting.
- Moving `effects.ts` into `src/carnival/`.
- Several balls on the lane at once.
- Matching the booth to the midway's time of day or weather (`src/conditions.ts`). Games only
  receive a canvas, so this needs a contract change in its own issue.
- Changes to `src/midway/`, `src/carnival/` or `src/games/index.ts`.
