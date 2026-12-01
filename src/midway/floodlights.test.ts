import { describe, expect, it } from 'vitest';
import {
  floodlightAim,
  floodlightDetails,
  floodlightFacing,
  floodlights,
  floodlightsAt,
  floodlightSpots,
  groundLight,
  groundLightStops,
  LAMP_HEIGHT,
} from './floodlights';

const CLEAR = { fog: 0, rain: 0, snow: 0 };

describe('floodlights', () => {
  it('switches off in clear daylight', () => {
    for (const time of ['morning', 'noon', 'afternoon'] as const) {
      expect(floodlights(time, CLEAR)).toEqual({ on: false, brightness: 0 });
    }
  });

  it('runs full at night and part way at dawn and in the evening', () => {
    expect(floodlights('night', CLEAR)).toEqual({ on: true, brightness: 1 });
    expect(floodlights('evening', CLEAR)).toEqual({ on: true, brightness: 0.7 });
    expect(floodlights('dawn', CLEAR)).toEqual({ on: true, brightness: 0.5 });
  });

  it('comes on by day when fog or heavy rain makes it hard to see', () => {
    expect(floodlights('noon', { fog: 0.5, rain: 0, snow: 0 })).toEqual({
      on: true,
      brightness: 0.3,
    });
    expect(floodlights('noon', { fog: 0.15, rain: 0.6, snow: 0 }).on).toBe(true);
  });

  it('stays off by day for an overcast sky or a drizzle', () => {
    expect(floodlights('noon', { fog: 0.15, rain: 0, snow: 0 }).on).toBe(false);
    expect(floodlights('noon', { fog: 0.1, rain: 0.25, snow: 0 }).on).toBe(false);
  });

  it('never runs brighter than full', () => {
    expect(floodlights('night', { fog: 0.5, rain: 1, snow: 0 }).brightness).toBe(1);
  });

  it('follows the local clock', () => {
    expect(floodlightsAt(new Date(2026, 5, 1, 12), CLEAR).on).toBe(false);
    expect(floodlightsAt(new Date(2026, 5, 1, 23, 30), CLEAR).brightness).toBe(1);
  });
});

describe('floodlightDetails', () => {
  it('says whether the lights are on, and how bright', () => {
    expect(floodlightDetails({ on: true, brightness: 0.7 })).toEqual([
      { label: 'Floodlights', value: 'On' },
      { label: 'Brightness', value: '70%' },
    ]);
    expect(floodlightDetails({ on: false, brightness: 0 })).toEqual([
      { label: 'Floodlights', value: 'Off, daylight' },
      { label: 'Brightness', value: '0%' },
    ]);
  });
});

describe('floodlightSpots', () => {
  it('stands a mast in each corner of the midway', () => {
    expect(floodlightSpots({ width: 24, height: 22 })).toEqual([
      { x: 0.5, y: 0.5 },
      { x: 23.5, y: 0.5 },
      { x: 0.5, y: 21.5 },
      { x: 23.5, y: 21.5 },
    ]);
  });
});

describe('floodlightAim', () => {
  const map = { width: 24, height: 22 };

  it('aims each mast part way in toward the middle of the midway', () => {
    expect(floodlightAim({ x: 0.5, y: 0.5 }, map).point).toEqual({ x: 6.25, y: 5.75 });
    expect(floodlightAim({ x: 23.5, y: 21.5 }, map).point).toEqual({ x: 17.75, y: 16.25 });
  });

  it('lays pools wide enough to meet in the middle', () => {
    for (const spot of floodlightSpots(map)) {
      const { point, radius } = floodlightAim(spot, map);
      expect(Math.hypot(12 - point.x, 11 - point.y)).toBeLessThan(radius);
    }
  });
});

describe('groundLight', () => {
  const reach = 6;
  const radius = 8;

  it('is brightest in the middle of the pool and gone past its edge', () => {
    expect(groundLight(0, reach, radius)).toBe(1);
    expect(groundLight(radius, reach, radius)).toBe(0);
    expect(groundLight(radius + 3, reach, radius)).toBe(0);
  });

  it('fades smoothly and steadily outward, with no hard edge', () => {
    const stops = groundLightStops(reach, radius, 40);
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i][1]).toBeLessThanOrEqual(stops[i - 1][1]);
      expect(stops[i - 1][1] - stops[i][1]).toBeLessThan(0.15);
    }
  });

  it('follows the inverse square law inside the beam', () => {
    // Near the axis the beam is full, so only distance and slant dim the light.
    const along = LAMP_HEIGHT ** 2 + reach ** 2;
    const s = 1;
    const expected = (along / (along + s * s)) ** 1.5;
    expect(groundLight(s, reach, radius)).toBeCloseTo(expected, 6);
  });

  it('is the same either side of the middle', () => {
    expect(groundLight(-3, reach, radius)).toBe(groundLight(3, reach, radius));
  });

  it('gives gradient stops from the middle out to the edge', () => {
    const stops = groundLightStops(reach, radius, 4);
    expect(stops.map(([at]) => at)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(stops[0][1]).toBe(1);
    expect(stops[4][1]).toBe(0);
  });
});

describe('floodlightFacing', () => {
  const map = { width: 12, height: 20 };

  it('turns each mast toward where its lamps are aimed, one tile long', () => {
    for (const spot of floodlightSpots(map)) {
      const facing = floodlightFacing(spot, map);
      const aim = floodlightAim(spot, map).point;
      expect(Math.hypot(facing.x, facing.y)).toBeCloseTo(1);
      expect(facing.x * (aim.x - spot.x) + facing.y * (aim.y - spot.y)).toBeGreaterThan(0);
      expect(facing.x * (aim.y - spot.y) - facing.y * (aim.x - spot.x)).toBeCloseTo(0);
    }
  });
});
