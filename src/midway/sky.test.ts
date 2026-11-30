import { describe, expect, it } from 'vitest';
import { skies } from './palette';
import { season, skyAt, skyLook, timeOfDay, TIMES_OF_DAY } from './sky';

describe('timeOfDay', () => {
  it('names each part of the day by the local hour', () => {
    expect(timeOfDay(2)).toBe('night');
    expect(timeOfDay(5.5)).toBe('dawn');
    expect(timeOfDay(9)).toBe('morning');
    expect(timeOfDay(12)).toBe('noon');
    expect(timeOfDay(15.75)).toBe('afternoon');
    expect(timeOfDay(18)).toBe('evening');
    expect(timeOfDay(22)).toBe('night');
  });
});

describe('TIMES_OF_DAY', () => {
  it('lists every time of day the sky has, once, from dawn to night', () => {
    expect([...TIMES_OF_DAY].sort()).toEqual(Object.keys(skies).sort());
    expect(TIMES_OF_DAY[0]).toBe('dawn');
    expect(TIMES_OF_DAY.at(-1)).toBe('night');
  });
});

describe('season', () => {
  it('follows the meteorological seasons in the north', () => {
    expect(season(0)).toBe('winter');
    expect(season(2)).toBe('spring');
    expect(season(6)).toBe('summer');
    expect(season(9)).toBe('autumn');
    expect(season(11)).toBe('winter');
  });

  it('turns the seasons round south of the equator', () => {
    expect(season(0, -33.9)).toBe('summer');
    expect(season(6, -33.9)).toBe('winter');
    expect(season(10, -33.9)).toBe('spring');
  });
});

describe('skyLook', () => {
  it('shows the stars only at night', () => {
    expect(skyLook('night', 'winter').stars).toBe(true);
    expect(skyLook('noon', 'winter').stars).toBe(false);
  });

  it('draws the sky of the local time and season', () => {
    const look = skyAt(new Date(2026, 10, 30, 19, 30), 51.5);
    expect(look.sky).toBe(skies.evening.sky);
    expect(look).toEqual(skyLook('evening', 'autumn'));
  });
});
