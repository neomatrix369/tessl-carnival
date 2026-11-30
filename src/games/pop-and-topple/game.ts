import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';
import {
  addBurst,
  addFlash,
  addFloatingText,
  addRing,
  addShake,
  createEffects,
  drawEffects,
  drawFlash,
  shakeOffset,
  stepEffects,
  type Effects,
  type Random,
} from '../water-cannon/effects';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const AMMO = 10;
/** Downward pull on a ball in px/s². */
export const GRAVITY = 500;
export const BALL_RADIUS = 8;
export const CAN_W = 32;
export const CAN_H = 26;
/** The y of the bottom row's centres. */
export const PYRAMID_BASE_Y = HEIGHT - 100;
export const PYRAMID_CENTERS = [WIDTH * 0.2, WIDTH * 0.5, WIDTH * 0.8];
export const SLING = { x: WIDTH / 2, y: HEIGHT - 50 } as const;
/** Ball speed in px/s with no charge. */
export const MIN_SPEED = 300;
/** Ball speed in px/s at full charge. */
export const MAX_SPEED = 900;
/** Seconds of holding to reach `MAX_SPEED`. */
export const MAX_CHARGE_TIME = 1.5;
/** Seconds before the balloon cans start drifting. */
export const DRIFT_DELAY = 4;
/** Pixels per second a drifting can rises. */
export const BALLOON_SPEED = 40;
/** Extra points for hitting a balloon can while it drifts. */
export const BALLOON_BONUS = 20;
/** Bonus for knocking off all 6 cans of one pyramid. */
export const PYRAMID_BONUS = 50;
/** The effects of one pop start within this many seconds, in a random order. */
export const POP_STAGGER = 0.12;
/** Seconds between the points of the arc preview. */
const PREVIEW_STEP = 0.06;
const ROWS = [3, 2, 1];

export interface Can {
  id: number;
  pyramidIndex: 0 | 1 | 2;
  /** 0 is the bottom row, 2 the top. */
  row: number;
  /** 0-based index within the row. */
  col: number;
  x: number;
  y: number;
  /** True only for the top can of each pyramid. */
  hasBalloon: boolean;
  /** Floating upward. */
  drifting: boolean;
  /** False once knocked off or escaped. */
  active: boolean;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PopAndToppleState {
  cans: Can[];
  balls: Ball[];
  effects: Effects;
  ammo: number;
  score: number;
  phase: 'playing' | 'over';
  /** Counts down from `DRIFT_DELAY`; at or below 0 the balloons have started drifting. */
  driftTimer: number;
  /** Set once all 6 cans of that pyramid are knocked off or escaped. */
  clearedPyramids: boolean[];
}

/** The y of a resting can's centre in the given row. */
export function canRestY(row: number): number {
  return PYRAMID_BASE_Y - row * CAN_H;
}

export function createState(): PopAndToppleState {
  const cans: Can[] = [];
  PYRAMID_CENTERS.forEach((cx, pyramidIndex) => {
    ROWS.forEach((count, row) => {
      for (let col = 0; col < count; col++) {
        cans.push({
          id: cans.length,
          pyramidIndex: pyramidIndex as 0 | 1 | 2,
          row,
          col,
          // Each row is centred on the pyramid.
          x: cx + (col - (count - 1) / 2) * CAN_W,
          y: canRestY(row),
          hasBalloon: row === 2,
          drifting: false,
          active: true,
        });
      }
    });
  });
  return {
    cans,
    balls: [],
    effects: createEffects(),
    ammo: AMMO,
    score: 0,
    phase: 'playing',
    driftTimer: DRIFT_DELAY,
    clearedPyramids: [false, false, false],
  };
}

export function isHit(ball: Ball, can: Can): boolean {
  return Math.hypot(ball.x - can.x, ball.y - can.y) <= BALL_RADIUS + CAN_W / 2;
}

/** Higher rows score more: 10 points per row, counting from the bottom. */
export function scoreForCan(can: Can): number {
  return 10 * (can.row + 1);
}

/** Ball speed after holding the charge this long; holding past `MAX_CHARGE_TIME` adds nothing. */
export function chargeToSpeed(holdSeconds: number): number {
  return MIN_SPEED + Math.min(holdSeconds / MAX_CHARGE_TIME, 1) * (MAX_SPEED - MIN_SPEED);
}

/** Velocity of a ball fired from the sling towards the aim point; always upward. */
function launchVelocity(aimX: number, aimY: number, holdSeconds: number) {
  const speed = chargeToSpeed(holdSeconds);
  const dx = aimX - SLING.x;
  const dy = Math.min(aimY - SLING.y, -1);
  const length = Math.hypot(dx, dy);
  return { vx: (dx / length) * speed, vy: (dy / length) * speed };
}

/** Points along the path a ball would take if fired now, starting at the sling. */
export function arcPreviewPoints(
  aimX: number,
  aimY: number,
  holdSeconds: number,
  steps = 25,
): { x: number; y: number }[] {
  const { vx, vy: launchVy } = launchVelocity(aimX, aimY, holdSeconds);
  let vy = launchVy;
  let x: number = SLING.x;
  let y: number = SLING.y;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < steps; i++) {
    points.push({ x, y });
    x += vx * PREVIEW_STEP;
    y += vy * PREVIEW_STEP;
    vy += GRAVITY * PREVIEW_STEP;
    if (y > HEIGHT + 20) break;
  }
  return points;
}

/** Fires one ball from the sling towards the aim point. Returns false if nothing fired. */
export function fire(
  state: PopAndToppleState,
  aimX: number,
  aimY: number,
  holdSeconds: number,
): boolean {
  if (state.phase !== 'playing' || state.ammo === 0) return false;
  state.balls.push({ x: SLING.x, y: SLING.y, ...launchVelocity(aimX, aimY, holdSeconds) });
  state.ammo -= 1;
  return true;
}

/**
 * Plays the effects of a can knocked off: a burst, a ring, a score pop, a
 * shake and a flash, each starting at a random moment within `POP_STAGGER`.
 * A drifting balloon can also pops its balloon.
 */
export function pop(
  state: PopAndToppleState,
  x: number,
  y: number,
  points: number,
  wasBalloon: boolean,
  random: Random = Math.random,
): void {
  const { colors } = theme;
  const delay = () => random() * POP_STAGGER;
  const { effects } = state;
  addBurst(
    effects,
    {
      x,
      y,
      count: 28,
      speed: 300,
      colors: [colors.stripeA, colors.stripeB, colors.accent],
      delay: delay(),
    },
    random,
  );
  addRing(effects, { x, y, maxRadius: 65, color: colors.stripeA, delay: delay() });
  addFloatingText(effects, {
    x,
    y: y - 10,
    text: `+${points}`,
    color: wasBalloon ? colors.water : colors.accent,
    rise: 75,
    delay: delay(),
  });
  addShake(effects, { strength: 8, delay: delay() });
  addFlash(effects, { color: colors.accent, alpha: 0.22, delay: delay() });
  if (wasBalloon) {
    addBurst(
      effects,
      { x, y: y - 20, count: 16, speed: 180, colors: [colors.water, colors.text], delay: delay() },
      random,
    );
    addRing(effects, { x, y: y - 20, maxRadius: 45, color: colors.water, delay: delay() });
  }
}

/** Advances the game by `dt` seconds. */
export function step(state: PopAndToppleState, dt: number, random: Random = Math.random): void {
  if (state.driftTimer > 0) {
    state.driftTimer -= dt;
    if (state.driftTimer <= 0) {
      for (const can of state.cans) {
        if (can.hasBalloon && can.active) can.drifting = true;
      }
    }
  }

  for (const can of state.cans) {
    if (!can.active || !can.drifting) continue;
    can.y -= BALLOON_SPEED * dt;
    // Escaped over the top of the booth: no points, no effects.
    if (can.y < -CAN_H) can.active = false;
  }

  const remaining: Ball[] = [];
  for (const ball of state.balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vy += GRAVITY * dt;

    const can = state.cans.find((c) => c.active && isHit(ball, c));
    if (can) {
      const bonus = can.hasBalloon && can.drifting ? BALLOON_BONUS : 0;
      const points = scoreForCan(can) + bonus;
      state.score += points;
      can.active = false;
      pop(state, can.x, can.y, points, bonus > 0, random);

      const index = can.pyramidIndex;
      const cleared = state.cans.every((c) => c.pyramidIndex !== index || !c.active);
      if (cleared && !state.clearedPyramids[index]) {
        state.clearedPyramids[index] = true;
        state.score += PYRAMID_BONUS;
        const x = PYRAMID_CENTERS[index];
        const y = canRestY(1);
        addFloatingText(state.effects, {
          x,
          y: y - 30,
          text: `Pyramid! +${PYRAMID_BONUS}`,
          color: theme.colors.accent,
          rise: 90,
          life: 1.2,
        });
        addShake(state.effects, { strength: 14 });
      }
    } else if (ball.y <= HEIGHT + 30 && ball.x >= -30 && ball.x <= WIDTH + 30) {
      remaining.push(ball);
    }
  }
  state.balls = remaining;

  stepEffects(state.effects, dt);

  if (state.ammo === 0 && state.balls.length === 0) state.phase = 'over';
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: PopAndToppleState,
  aim: { x: number; y: number },
  charging: boolean,
  chargeStart: number,
) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // The whole booth shakes; the margin hides the edges as it moves.
  const shake = shakeOffset(state.effects);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  // The shelf the pyramids stand on.
  ctx.fillStyle = colors.wood;
  ctx.fillRect(0, PYRAMID_BASE_Y + CAN_H / 2 + 4, WIDTH, 6);

  for (const can of state.cans) {
    if (!can.active) continue;
    const left = can.x - CAN_W / 2;
    const top = can.y - CAN_H / 2;
    ctx.fillStyle = colors.stripeB;
    ctx.strokeStyle = colors.muted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, top, CAN_W, CAN_H, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.stripeA;
    ctx.fillRect(left, can.y - 4, CAN_W, 8);

    if (can.hasBalloon) {
      // The balloon is tied to the can, so it rises with it.
      const balloonY = top - 20;
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(can.x, top);
      ctx.lineTo(can.x, balloonY);
      ctx.stroke();
      ctx.fillStyle = colors.water;
      ctx.beginPath();
      ctx.arc(can.x, balloonY, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawEffects(ctx, state.effects);

  ctx.fillStyle = colors.accent;
  ctx.strokeStyle = colors.text;
  ctx.lineWidth = 2;
  for (const ball of state.balls) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (charging) {
    const held = (performance.now() - chargeStart) / 1000;

    ctx.fillStyle = colors.text;
    ctx.globalAlpha = 0.35;
    for (const point of arcPreviewPoints(aim.x, aim.y, held)) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // The stretched band: two lines from the sling to the aim.
    const length = Math.hypot(aim.x - SLING.x, aim.y - SLING.y) || 1;
    const nx = (-(aim.y - SLING.y) / length) * 5;
    const ny = ((aim.x - SLING.x) / length) * 5;
    ctx.strokeStyle = colors.wood;
    ctx.lineWidth = 2;
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(SLING.x + nx * side, SLING.y + ny * side);
      ctx.lineTo(aim.x + nx * side, aim.y + ny * side);
      ctx.stroke();
    }

    // Charge meter.
    const charge = Math.min(held, MAX_CHARGE_TIME);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(SLING.x, SLING.y, 36, 0, (charge / MAX_CHARGE_TIME) * Math.PI * 2);
    ctx.stroke();
  }

  // Slingshot: a stem with two prongs splaying upward.
  ctx.strokeStyle = colors.wood;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SLING.x, SLING.y);
  ctx.lineTo(SLING.x, SLING.y + 40);
  for (const side of [1, -1]) {
    const angle = (side * 25 * Math.PI) / 180;
    ctx.moveTo(SLING.x, SLING.y);
    ctx.lineTo(SLING.x + Math.sin(angle) * 28, SLING.y - Math.cos(angle) * 28);
  }
  ctx.stroke();
  ctx.lineCap = 'butt';

  ctx.restore();

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Balls ${state.ammo}/${AMMO}`, WIDTH - 16, HEIGHT - 20);

  drawFlash(ctx, state.effects, WIDTH, HEIGHT);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Out of balls! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const popAndTopple: CarnivalGame = {
  id: 'pop-and-topple',
  name: 'Pop & Topple',
  description: 'Topple the tin-can pyramids before the balloon cans float away.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;
    let charging = false;
    let chargeStart = 0;
    const aim = { x: SLING.x, y: 0 };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onMove = (event: PointerEvent) => Object.assign(aim, toCanvas(event));
    const onDown = (event: PointerEvent) => {
      Object.assign(aim, toCanvas(event));
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
        return;
      }
      charging = true;
      chargeStart = performance.now();
    };
    const onUp = (event: PointerEvent) => {
      Object.assign(aim, toCanvas(event));
      if (!charging) return;
      charging = false;
      fire(state, aim.x, aim.y, (performance.now() - chargeStart) / 1000);
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(popAndTopple.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim, charging, chargeStart);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
    };
  },
};

export default popAndTopple;
