import { describe, expect, it } from 'vitest';
import type { Season } from './sky';
import {
  createParticle,
  fillParticles,
  MAX_PARTICLES,
  moveParticle,
  particleCounts,
  weatherLook,
} from './weather';

const WEATHERS = [
  'Clear sky',
  'Mostly clear',
  'Partly cloudy',
  'Overcast',
  'Fog',
  'Drizzle',
  'Rain',
  'Snow',
  'Rain showers',
  'Snow showers',
  'Thunderstorm',
  'Unknown',
];
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const fixed = (value: number) => () => value;

describe('weatherLook', () => {
  it('shows a light drizzle with falling leaves and a breeze in autumn', () => {
    const look = weatherLook('Drizzle', 'autumn');
    expect(look.rain).toBeGreaterThan(0);
    expect(look.rain).toBeLessThan(weatherLook('Rain', 'autumn').rain);
    expect(look.driftKind).toBe('leaf');
    expect(look.drift).toBeGreaterThan(0);
    expect(look.wind).toBeGreaterThan(weatherLook('Drizzle', 'summer').wind);
    expect(look.snow).toBe(0);
  });

  it('falls as snow, never rain, when it snows', () => {
    const look = weatherLook('Snow showers', 'winter');
    expect(look.snow).toBeGreaterThan(weatherLook('Snow', 'winter').snow);
    expect(look.rain).toBe(0);
  });

  it('brings blossom in spring and seeds in summer, and nothing extra in winter', () => {
    expect(weatherLook('Clear sky', 'spring').driftKind).toBe('petal');
    expect(weatherLook('Clear sky', 'summer').driftKind).toBe('seed');
    expect(weatherLook('Clear sky', 'winter').drift).toBe(0);
  });

  it('thins the season out in heavy rain', () => {
    expect(weatherLook('Rain showers', 'autumn').drift).toBeLessThan(
      weatherLook('Clear sky', 'autumn').drift,
    );
  });

  it('flashes lightning only in a thunderstorm, and mists over in fog', () => {
    expect(weatherLook('Thunderstorm', 'summer').lightning).toBe(true);
    expect(weatherLook('Rain', 'summer').lightning).toBe(false);
    expect(weatherLook('Fog', 'spring').fog).toBeGreaterThan(weatherLook('Overcast', 'spring').fog);
    expect(weatherLook('Clear sky', 'spring').fog).toBe(0);
  });

  it('draws only the season when the weather is unknown', () => {
    expect(weatherLook(undefined, 'autumn')).toEqual(weatherLook('Clear sky', 'autumn'));
    expect(weatherLook('Unknown', 'autumn')).toEqual(weatherLook('Clear sky', 'autumn'));
  });

  it('keeps every weather and season between still and full', () => {
    for (const weather of WEATHERS) {
      for (const when of SEASONS) {
        const look = weatherLook(weather, when);
        for (const amount of [look.rain, look.snow, look.drift, look.wind, look.fog]) {
          expect(amount).toBeGreaterThanOrEqual(0);
          expect(amount).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe('particleCounts', () => {
  it('draws only the season’s own drift', () => {
    const counts = particleCounts(weatherLook('Drizzle', 'autumn'));
    expect(counts.rain).toBe(Math.round(MAX_PARTICLES.rain * 0.25));
    expect(counts.leaf).toBeGreaterThan(0);
    expect(counts.petal).toBe(0);
    expect(counts.seed).toBe(0);
    expect(counts.snow).toBe(0);
  });
});

describe('fillParticles', () => {
  it('adds what the weather is missing and drops what it no longer has', () => {
    const rainy = fillParticles([], weatherLook('Rain', 'autumn'), Math.random);
    expect(rainy.filter((p) => p.kind === 'rain')).toHaveLength(
      particleCounts(weatherLook('Rain', 'autumn')).rain,
    );

    const clear = fillParticles(rainy, weatherLook('Clear sky', 'autumn'), Math.random);
    expect(clear.some((p) => p.kind === 'rain')).toBe(false);
    expect(clear.filter((p) => p.kind === 'leaf').length).toBeGreaterThan(0);
  });

  it('keeps the particles already falling', () => {
    const look = weatherLook('Snow', 'winter');
    const first = fillParticles([], look, Math.random);
    const second = fillParticles(first, look, Math.random);
    expect(second).toEqual(first);
    expect(second[0]).toBe(first[0]);
  });
});

describe('moveParticle', () => {
  it('drops rain much faster than leaves', () => {
    const rain = createParticle('rain', fixed(0.5));
    const leaf = createParticle('leaf', fixed(0.5));
    moveParticle(rain, 0, 0.1, fixed(0.5));
    moveParticle(leaf, 0, 0.1, fixed(0.5));
    expect(rain.y - 0.5).toBeGreaterThan((leaf.y - 0.5) * 5);
  });

  it('blows with the wind', () => {
    const still = { ...createParticle('rain', fixed(0.5)) };
    const windy = { ...still };
    moveParticle(still, 0, 0.1, fixed(0.5));
    moveParticle(windy, 1, 0.1, fixed(0.5));
    expect(windy.x).toBeGreaterThan(still.x);
  });

  it('comes back in at the top once it falls out of view', () => {
    const p = { ...createParticle('rain', fixed(0.5)), y: 0.99 };
    moveParticle(p, 0, 0.1, fixed(0.25));
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThan(0.2);
    expect(p.x).toBe(0.25);
  });
});
