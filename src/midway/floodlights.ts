import type { ConditionsDetail } from '../conditions';
import { timeOfDay, type TimeOfDay } from './sky';
import type { WeatherLook } from './weather';
import type { MidwayMap, Point } from './world';

/** The floodlights round the midway: whether they're on, and how bright, 0 to 1. */
export interface FloodlightLook {
  on: boolean;
  brightness: number;
}

/** How dark each time of day is, 0 (full daylight) to 1 (night). */
const DARKNESS: Record<TimeOfDay, number> = {
  night: 1,
  evening: 0.7,
  dawn: 0.5,
  morning: 0,
  noon: 0,
  afternoon: 0,
};

/** Below this, there's light enough to see by and the floodlights switch off. */
const SWITCH_ON = 0.15;

/**
 * The floodlights for how well the visitor can see: off in daylight, full at
 * night, and part way at dawn and in the evening. Fog, and heavy rain or snow,
 * make it harder to see, so they turn the lights up, even by day. Brightness
 * goes in steps of 5%.
 */
export function floodlights(
  time: TimeOfDay,
  weather: Pick<WeatherLook, 'fog' | 'rain' | 'snow'>,
): FloodlightLook {
  const gloom = Math.max(weather.fog, 0.5 * Math.max(weather.rain, weather.snow));
  const level = Math.min(1, DARKNESS[time] + 0.6 * gloom);
  const brightness = level < SWITCH_ON ? 0 : Math.round(level * 20) / 20;
  return { on: brightness > 0, brightness };
}

/** The floodlights for a moment in local time and the weather then. */
export function floodlightsAt(
  date: Date,
  weather: Pick<WeatherLook, 'fog' | 'rain' | 'snow'>,
): FloodlightLook {
  return floodlights(timeOfDay(date.getHours() + date.getMinutes() / 60), weather);
}

/** The floodlights badge's rows: whether they're on, and how bright. */
export function floodlightDetails(look: FloodlightLook): ConditionsDetail[] {
  return [
    { label: 'Floodlights', value: look.on ? 'On' : 'Off, daylight' },
    { label: 'Brightness', value: `${Math.round(look.brightness * 100)}%` },
  ];
}

/** Where the floodlight masts stand: one in each corner of the hedge. */
export function floodlightSpots(map: Pick<MidwayMap, 'width' | 'height'>): Point[] {
  const { width: w, height: h } = map;
  return [
    { x: 0.5, y: 0.5 },
    { x: w - 0.5, y: 0.5 },
    { x: 0.5, y: h - 0.5 },
    { x: w - 0.5, y: h - 0.5 },
  ];
}

/** How far in from its mast, toward the middle of the midway, each floodlight is aimed. */
const AIM = 0.5;

/**
 * Where a mast's lamps are aimed, and how wide a pool of light they lay
 * there, in tiles: tilted in toward the middle, so the pools overlap there
 * and fall off toward the hedge, the way real floodlights cover a yard.
 */
export function floodlightAim(
  spot: Point,
  map: Pick<MidwayMap, 'width' | 'height'>,
): { point: Point; radius: number } {
  const { width: w, height: h } = map;
  return {
    point: { x: spot.x + (w / 2 - spot.x) * AIM, y: spot.y + (h / 2 - spot.y) * AIM },
    radius: (w + h) / 5,
  };
}
