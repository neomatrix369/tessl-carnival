import { canvasFont } from '../../carnival';

/**
 * Short-lived visual effects: droplet bursts, rings, floating text, screen
 * shake and flash. Nothing here knows about Water Cannon: callers pass in
 * positions, sizes and theme colours, so another game can reuse this file as
 * it is. Every effect can start after a delay; until then it waits unseen.
 */

/** Returns a number in [0, 1), like `Math.random`. Pass your own in tests. */
export type Random = () => number;

interface Timed {
  /** Seconds since the effect started; negative while it waits to start. */
  age: number;
  /** Seconds the effect lasts once it has started. */
  life: number;
}

export interface Particle extends Timed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  /** Downward pull in px/s². */
  gravity: number;
}

export interface Ring extends Timed {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
}

export interface FloatingText extends Timed {
  x: number;
  y: number;
  text: string;
  color: string;
  /** Pixels the text rises over its life. */
  rise: number;
}

export interface Shake extends Timed {
  /** Largest offset in pixels, at the start. */
  strength: number;
}

export interface Flash extends Timed {
  color: string;
  /** Opacity at the start. */
  alpha: number;
}

export interface Effects {
  particles: Particle[];
  rings: Ring[];
  texts: FloatingText[];
  shakes: Shake[];
  flashes: Flash[];
}

export function createEffects(): Effects {
  return { particles: [], rings: [], texts: [], shakes: [], flashes: [] };
}

/** True when nothing is waiting or playing. */
export function isIdle(effects: Effects): boolean {
  return Object.values(effects).every((list: Timed[]) => list.length === 0);
}

/** How far through its life an effect is, from 0 to 1. */
function progress(effect: Timed): number {
  return Math.min(Math.max(effect.age / effect.life, 0), 1);
}

export interface BurstOptions {
  x: number;
  y: number;
  count: number;
  /** Fastest droplet speed in px/s. */
  speed: number;
  /** Droplets pick one of these colours at random. */
  colors: readonly string[];
  life?: number;
  delay?: number;
}

/** A spray of droplets flying out in every direction, then falling. */
export function addBurst(effects: Effects, options: BurstOptions, random: Random): void {
  const { x, y, count, speed, colors, life = 0.7, delay = 0 } = options;
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const velocity = speed * (0.35 + random() * 0.65);
    effects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      // A little upward kick, so the burst fountains before it falls.
      vy: Math.sin(angle) * velocity - speed * 0.3,
      radius: 2 + random() * 3,
      color: colors[Math.floor(random() * colors.length)],
      gravity: 700,
      age: -delay,
      life: life * (0.7 + random() * 0.3),
    });
  }
}

export interface TrailOptions {
  x: number;
  y: number;
  /** The moving thing's velocity; mist drifts the other way. */
  vx: number;
  vy: number;
  count: number;
  colors: readonly string[];
}

/** Fine mist left behind something moving. */
export function addTrail(effects: Effects, options: TrailOptions, random: Random): void {
  const { x, y, vx, vy, count, colors } = options;
  for (let i = 0; i < count; i++) {
    effects.particles.push({
      x: x + (random() - 0.5) * 6,
      y: y + (random() - 0.5) * 6,
      vx: -vx * 0.08 + (random() - 0.5) * 60,
      vy: -vy * 0.08 + (random() - 0.5) * 60,
      radius: 1.5 + random() * 2,
      color: colors[Math.floor(random() * colors.length)],
      gravity: 120,
      age: 0,
      life: 0.25 + random() * 0.2,
    });
  }
}

export function addRing(
  effects: Effects,
  options: {
    x: number;
    y: number;
    maxRadius: number;
    color: string;
    life?: number;
    delay?: number;
  },
): void {
  const { life = 0.5, delay = 0, ...ring } = options;
  effects.rings.push({ ...ring, age: -delay, life });
}

export function addFloatingText(
  effects: Effects,
  options: {
    x: number;
    y: number;
    text: string;
    color: string;
    rise?: number;
    life?: number;
    delay?: number;
  },
): void {
  const { rise = 70, life = 0.9, delay = 0, ...text } = options;
  effects.texts.push({ ...text, rise, age: -delay, life });
}

export function addShake(
  effects: Effects,
  options: { strength: number; life?: number; delay?: number },
): void {
  const { strength, life = 0.3, delay = 0 } = options;
  effects.shakes.push({ strength, age: -delay, life });
}

export function addFlash(
  effects: Effects,
  options: { color: string; alpha: number; life?: number; delay?: number },
): void {
  const { life = 0.2, delay = 0, ...flash } = options;
  effects.flashes.push({ ...flash, age: -delay, life });
}

/** Advances every effect by `dt` seconds and drops the finished ones. */
export function stepEffects(effects: Effects, dt: number): void {
  for (const particle of effects.particles) {
    particle.age += dt;
    if (particle.age < 0) continue;
    particle.vy += particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  for (const list of [effects.rings, effects.texts, effects.shakes, effects.flashes]) {
    for (const effect of list) effect.age += dt;
  }
  const alive = (effect: Timed) => effect.age < effect.life;
  effects.particles = effects.particles.filter(alive);
  effects.rings = effects.rings.filter(alive);
  effects.texts = effects.texts.filter(alive);
  effects.shakes = effects.shakes.filter(alive);
  effects.flashes = effects.flashes.filter(alive);
}

/** How far to move the whole scene this frame. Fades to nothing as shakes end. */
export function shakeOffset(effects: Effects): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const shake of effects.shakes) {
    if (shake.age < 0) continue;
    const size = shake.strength * (1 - progress(shake));
    x += size * Math.sin(shake.age * 95);
    y += size * Math.cos(shake.age * 73);
  }
  return { x, y };
}

/** Draws the droplets, rings and floating text. */
export function drawEffects(ctx: CanvasRenderingContext2D, effects: Effects): void {
  ctx.save();
  ctx.lineWidth = 3;
  for (const ring of effects.rings) {
    if (ring.age < 0) continue;
    const t = progress(ring);
    // Ease out, so the ring bursts open and then slows.
    const radius = ring.maxRadius * (1 - (1 - t) * (1 - t));
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = ring.color;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const particle of effects.particles) {
    if (particle.age < 0) continue;
    ctx.globalAlpha = 1 - progress(particle);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.font = canvasFont('title', 'bold');
  for (const text of effects.texts) {
    if (text.age < 0) continue;
    const t = progress(text);
    ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    ctx.fillStyle = text.color;
    // Pop in a little larger, then settle.
    const scale = 1 + 0.4 * Math.max(0, 1 - t * 5);
    ctx.save();
    ctx.translate(text.x, text.y - text.rise * (1 - (1 - t) * (1 - t)));
    ctx.scale(scale, scale);
    ctx.fillText(text.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** Tints the whole canvas for each flash that is playing. */
export function drawFlash(
  ctx: CanvasRenderingContext2D,
  effects: Effects,
  width: number,
  height: number,
): void {
  ctx.save();
  for (const flash of effects.flashes) {
    if (flash.age < 0) continue;
    ctx.globalAlpha = flash.alpha * (1 - progress(flash));
    ctx.fillStyle = flash.color;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
