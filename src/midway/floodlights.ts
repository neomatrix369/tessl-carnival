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

/**
 * Which way a mast's lamp bank faces, as a tile direction one tile long: in
 * toward where its lamps are aimed, so from the far side of the midway you
 * see the lamps, and from behind the mast the back of the bank.
 */
export function floodlightFacing(spot: Point, map: Pick<MidwayMap, 'width' | 'height'>): Point {
  const { point } = floodlightAim(spot, map);
  const dx = point.x - spot.x;
  const dy = point.y - spot.y;
  const length = Math.hypot(dx, dy);
  return { x: dx / length, y: dy / length };
}

/** How high a mast's lamps stand over the ground, in tiles. */
export const LAMP_HEIGHT = 4;

/**
 * How much light a mast's lamps lay on the ground `offset` tiles out from the
 * middle of their pool, 1 there and 0 past the pool's edge. It follows a real
 * lamp: the light spreads with the square of the distance it travels, lands
 * more thinly where it strikes the ground at a slant, and the beam's edge
 * softens out instead of stopping at a line. `reach` is how far the lamps are
 * from the pool's middle along the ground, and `radius` how wide the pool is.
 */
export function groundLight(offset: number, reach: number, radius: number): number {
  const along = LAMP_HEIGHT * LAMP_HEIGHT + reach * reach;
  const off = Math.abs(offset);
  if (off >= radius) return 0;
  const lit = (s: number) => {
    const travel = Math.sqrt(along + s * s);
    // How far off the beam's axis the light goes, against the beam's half-width.
    const angle = Math.acos(Math.sqrt(along) / travel) / Math.atan(radius / Math.sqrt(along));
    const beam = angle < 0.4 ? 1 : 1 - smoothstep((angle - 0.4) / 0.6);
    return (beam * LAMP_HEIGHT) / travel ** 3;
  };
  return lit(off) / lit(0);
}

function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** `groundLight` across a pool, as `steps + 1` gradient stops from the middle out. */
export function groundLightStops(reach: number, radius: number, steps = 8): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const at = i / steps;
    return [at, groundLight(at * radius, reach, radius)];
  });
}
