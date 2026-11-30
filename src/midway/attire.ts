import { palette } from './palette';
import type { Look } from './render';
import type { Season } from './sky';

/**
 * What the weather and the season dress people in: light clothes in the warm,
 * jackets in the cold, rain gear in the rain and woolly hats in the snow.
 */
export interface Attire {
  warmth: 'light' | 'mild' | 'warm';
  /** Rain or drizzle: people carry umbrellas or wear raincoats. */
  wet: boolean;
  /** Snow: warm jackets and beanies. */
  snowy: boolean;
}

const WET = new Set(['Drizzle', 'Rain', 'Rain showers', 'Thunderstorm']);
const SNOWY = new Set(['Snow', 'Snow showers']);

/** Degrees Celsius at or below which people wrap up, and at or above which they dress light. */
const COLD = 8;
const HOT = 20;

/** How warm each season feels when the temperature isn't known. */
const SEASON_WARMTH: Record<Season, Attire['warmth']> = {
  spring: 'mild',
  summer: 'light',
  autumn: 'mild',
  winter: 'warm',
};

/**
 * The attire for the weather the badge names, in a season. A temperature in
 * °C, when known, decides how warm the clothes are; otherwise the season does.
 * Snow always means warm clothes.
 */
export function attireFor(weather: string | undefined, season: Season, celsius?: number): Attire {
  const snowy = weather !== undefined && SNOWY.has(weather);
  const wet = weather !== undefined && WET.has(weather);
  let warmth = SEASON_WARMTH[season];
  if (celsius !== undefined) warmth = celsius <= COLD ? 'warm' : celsius >= HOT ? 'light' : 'mild';
  if (snowy) warmth = 'warm';
  return { warmth, wet, snowy };
}

/** A temperature in °C, from the unit the weather lookup gave. */
export function toCelsius(temperature: number, unit: string): number {
  return unit.includes('F') ? ((temperature - 32) * 5) / 9 : temperature;
}

/**
 * Dresses a person for the attire. `n` picks between choices, so a crowd in
 * the rain is a mix of umbrellas and raincoats.
 */
export function dress(look: Look, attire: Attire, n: number): Look {
  const dressed: Look = { ...look };
  const jacket = palette.jackets[n % palette.jackets.length];
  if (attire.warmth === 'light') {
    dressed.shorts = true;
  } else if (attire.warmth === 'mild') {
    dressed.sleeves = look.shirt;
  } else {
    dressed.jacket = jacket;
    dressed.sleeves = jacket;
  }
  if (attire.snowy) {
    dressed.beanie = palette.beanies[n % palette.beanies.length];
    dressed.cap = undefined;
  }
  if (attire.wet) {
    if (n % 2 === 0) {
      dressed.umbrella = palette.umbrellas[(n >> 1) % palette.umbrellas.length];
    } else {
      dressed.jacket = palette.raincoat;
      dressed.sleeves = palette.raincoat;
      dressed.hood = true;
      dressed.shorts = false;
      dressed.cap = undefined;
    }
  }
  return dressed;
}
