import { seasonWashes, skies } from './palette';

export type TimeOfDay = keyof typeof skies;
export type Season = keyof typeof seasonWashes;

/** How the midway looks: the sky, the light over the map and the season. */
export interface SkyLook {
  skyHigh: string;
  sky: string;
  cloud: string;
  cloudShade: string;
  /** Laid over the whole map for the time of day. */
  wash: string;
  /** Laid over the whole map for the season. */
  seasonWash: string;
  stars: boolean;
}

export const SEASONS = Object.keys(seasonWashes) as Season[];

/** The times of day in the order a day goes through them. */
export const TIMES_OF_DAY: TimeOfDay[] = [
  'dawn',
  'morning',
  'noon',
  'afternoon',
  'evening',
  'night',
];

/** The time of day at a local hour, 0 to 24, minutes as a fraction. */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour < 5) return 'night';
  if (hour < 7) return 'dawn';
  if (hour < 11) return 'morning';
  if (hour < 14) return 'noon';
  if (hour < 17) return 'afternoon';
  if (hour < 20) return 'evening';
  return 'night';
}

/**
 * The season by meteorological months: spring is March to May in the north.
 * South of the equator (a negative latitude) the seasons are the other way round.
 */
export function season(month: number, latitude = 0): Season {
  const north: Season[] = ['winter', 'spring', 'summer', 'autumn'];
  const index = Math.floor(((month + 1) % 12) / 3);
  return latitude < 0 ? north[(index + 2) % 4] : north[index];
}

export function skyLook(time: TimeOfDay, when: Season): SkyLook {
  return { ...skies[time], seasonWash: seasonWashes[when], stars: time === 'night' };
}

/** The look for a moment in local time, at a latitude when it's known. */
export function skyAt(date: Date, latitude?: number): SkyLook {
  const hour = date.getHours() + date.getMinutes() / 60;
  return skyLook(timeOfDay(hour), season(date.getMonth(), latitude));
}
