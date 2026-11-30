import { describe, expect, it } from 'vitest';
import { floodlightDetails, floodlights, floodlightsAt, floodlightSpots } from './floodlights';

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
