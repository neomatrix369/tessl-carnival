import type { Season } from './sky';

/** What falls or drifts across the midway. */
export type ParticleKind = 'rain' | 'snow' | 'leaf' | 'petal' | 'seed';

/**
 * The weather over the midway: how much of each thing falls, 0 to 1, and the
 * wind. Everything is kept light, so the midway stays easy to see.
 */
export interface WeatherLook {
  rain: number;
  snow: number;
  /** Falling leaves, blossom or seeds for the season, when it has any. */
  drift: number;
  driftKind?: 'leaf' | 'petal' | 'seed';
  /** Sideways push, 0 (still) to 1 (a gale). */
  wind: number;
  /** A grey mist over the map, 0 to 1. */
  fog: number;
  lightning: boolean;
}

/** Rain, snow, fog and wind for each weather the conditions badge names. */
const SKIES: Record<string, Partial<WeatherLook>> = {
  'Clear sky': {},
  'Mostly clear': {},
  'Partly cloudy': { wind: 0.1 },
  Overcast: { fog: 0.15, wind: 0.1 },
  Fog: { fog: 0.5 },
  Drizzle: { rain: 0.25, fog: 0.1, wind: 0.1 },
  Rain: { rain: 0.6, fog: 0.15, wind: 0.2 },
  'Rain showers': { rain: 0.8, fog: 0.15, wind: 0.35 },
  Snow: { snow: 0.6, fog: 0.1, wind: 0.1 },
  'Snow showers': { snow: 0.9, fog: 0.15, wind: 0.3 },
  Thunderstorm: { rain: 1, fog: 0.25, wind: 0.5, lightning: true },
};

/** Every weather the midway can draw, in the order the badge's weather codes run. */
export const WEATHER_NAMES = Object.keys(SKIES);

/** What each season adds: blossom in spring, seeds in summer, leaves and a breeze in autumn. */
const SEASONS: Record<Season, Pick<WeatherLook, 'drift' | 'driftKind' | 'wind'>> = {
  spring: { drift: 0.25, driftKind: 'petal', wind: 0.15 },
  summer: { drift: 0.15, driftKind: 'seed', wind: 0.05 },
  autumn: { drift: 0.35, driftKind: 'leaf', wind: 0.35 },
  winter: { drift: 0, wind: 0.25 },
};

/**
 * The weather to draw for the weather the badge names, at the visitor's place,
 * in the season there. Unknown weather draws only the season. Heavy rain or
 * snow thins out the season's leaves or blossom.
 */
export function weatherLook(weather: string | undefined, season: Season): WeatherLook {
  const sky = (weather && SKIES[weather]) || {};
  const time = SEASONS[season];
  const rain = sky.rain ?? 0;
  const snow = sky.snow ?? 0;
  return {
    rain,
    snow,
    drift: time.drift * (1 - 0.6 * Math.max(rain, snow)),
    driftKind: time.driftKind,
    wind: Math.min(1, (sky.wind ?? 0) + time.wind),
    fog: sky.fog ?? 0,
    lightning: sky.lightning ?? false,
  };
}

/** A particle in screen space: x and y run 0 to 1 across the view. */
export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  /** 0 to 1, so particles fall at slightly different speeds and sizes. */
  size: number;
  /** Where in its sway or spin the particle starts. */
  phase: number;
}

/** The most of each kind on screen at full strength. */
export const MAX_PARTICLES: Record<ParticleKind, number> = {
  rain: 160,
  snow: 120,
  leaf: 24,
  petal: 30,
  seed: 18,
};

/** Fall speed, in views per second, and how far wind pushes each kind. */
const MOTION: Record<ParticleKind, { fall: number; push: number }> = {
  rain: { fall: 1.1, push: 0.35 },
  snow: { fall: 0.09, push: 0.12 },
  leaf: { fall: 0.07, push: 0.18 },
  petal: { fall: 0.05, push: 0.14 },
  seed: { fall: 0.025, push: 0.1 },
};

/** How many of each kind the weather wants on screen. */
export function particleCounts(look: WeatherLook): Record<ParticleKind, number> {
  const count = (kind: ParticleKind, amount: number) => Math.round(MAX_PARTICLES[kind] * amount);
  return {
    rain: count('rain', look.rain),
    snow: count('snow', look.snow),
    leaf: look.driftKind === 'leaf' ? count('leaf', look.drift) : 0,
    petal: look.driftKind === 'petal' ? count('petal', look.drift) : 0,
    seed: look.driftKind === 'seed' ? count('seed', look.drift) : 0,
  };
}

export function createParticle(kind: ParticleKind, random: () => number): Particle {
  return { kind, x: random(), y: random(), size: random(), phase: random() * Math.PI * 2 };
}

/**
 * Keeps the right number of each kind: adds the missing ones anywhere on
 * screen and drops the extras, so a change in the weather shows at once.
 */
export function fillParticles(
  particles: readonly Particle[],
  look: WeatherLook,
  random: () => number,
): Particle[] {
  const counts = particleCounts(look);
  const kept: Particle[] = [];
  const have: Record<ParticleKind, number> = { rain: 0, snow: 0, leaf: 0, petal: 0, seed: 0 };
  for (const p of particles) {
    if (have[p.kind] < counts[p.kind]) {
      kept.push(p);
      have[p.kind]++;
    }
  }
  for (const kind of Object.keys(counts) as ParticleKind[]) {
    for (let i = have[kind]; i < counts[kind]; i++) kept.push(createParticle(kind, random));
  }
  return kept;
}

/**
 * Moves a particle down and with the wind for `dt` seconds. Leaves, blossom,
 * seeds and snow sway as they go. One that leaves the view comes back in at the
 * top, or at the side the wind blows from.
 */
export function moveParticle(p: Particle, wind: number, dt: number, random: () => number) {
  const { fall, push } = MOTION[p.kind];
  const sway = p.kind === 'rain' ? 0 : Math.sin(p.phase) * 0.04;
  p.phase += dt * (p.kind === 'rain' ? 0 : 1.5 + p.size);
  p.y += fall * (0.7 + 0.6 * p.size) * dt;
  p.x += (push * wind + sway) * dt;
  if (p.y > 1) {
    p.y -= 1;
    p.x = random();
  }
  if (p.x > 1) p.x -= 1;
  if (p.x < 0) p.x += 1;
}

/** Seconds until the next flash of lightning: every 6 to 16 seconds. */
export function nextLightning(random: () => number): number {
  return 6 + random() * 10;
}
