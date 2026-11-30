import { describe, expect, it } from 'vitest';
import { attireFor, dress, toCelsius } from './attire';
import { palette } from './palette';
import { visitorLook } from './render';

describe('attireFor', () => {
  it('dresses for the season when the temperature is unknown', () => {
    expect(attireFor('Clear sky', 'summer').warmth).toBe('light');
    expect(attireFor('Clear sky', 'autumn').warmth).toBe('mild');
    expect(attireFor('Clear sky', 'winter').warmth).toBe('warm');
  });

  it('lets a known temperature decide how warm the clothes are', () => {
    expect(attireFor('Clear sky', 'winter', 25).warmth).toBe('light');
    expect(attireFor('Clear sky', 'summer', 4).warmth).toBe('warm');
    expect(attireFor('Clear sky', 'summer', 14).warmth).toBe('mild');
  });

  it('brings out rain gear in rain and drizzle, but not under a clear sky', () => {
    expect(attireFor('Drizzle', 'spring').wet).toBe(true);
    expect(attireFor('Rain showers', 'spring').wet).toBe(true);
    expect(attireFor('Thunderstorm', 'spring').wet).toBe(true);
    expect(attireFor('Overcast', 'spring').wet).toBe(false);
    expect(attireFor(undefined, 'spring').wet).toBe(false);
  });

  it('wraps everyone up warm in the snow, whatever the season', () => {
    expect(attireFor('Snow', 'summer', 25)).toEqual({ warmth: 'warm', wet: false, snowy: true });
  });
});

describe('toCelsius', () => {
  it('converts Fahrenheit and leaves Celsius alone', () => {
    expect(toCelsius(50, '°F')).toBeCloseTo(10);
    expect(toCelsius(11, '°C')).toBe(11);
  });
});

describe('dress', () => {
  const look = visitorLook(3);
  const people = [0, 1, 2, 3, 4, 5];

  it('puts people in shorts and bare arms when it is warm', () => {
    const dressed = dress(look, attireFor('Clear sky', 'summer'), 0);
    expect(dressed.shorts).toBe(true);
    expect(dressed.sleeves).toBeUndefined();
    expect(dressed.jacket).toBeUndefined();
  });

  it('gives people long sleeves when it is mild, and jackets when it is cold', () => {
    expect(dress(look, attireFor('Clear sky', 'spring'), 0).sleeves).toBe(look.shirt);
    const cold = dress(look, attireFor('Clear sky', 'winter'), 0);
    expect(palette.jackets).toContain(cold.jacket);
    expect(cold.sleeves).toBe(cold.jacket);
  });

  it('gives a crowd in the rain a mix of umbrellas and raincoats', () => {
    const crowd = people.map((n) => dress(look, attireFor('Rain', 'autumn'), n));
    expect(crowd.some((p) => p.umbrella)).toBe(true);
    const coats = crowd.filter((p) => p.jacket === palette.raincoat);
    expect(coats.length).toBeGreaterThan(0);
    expect(coats.every((p) => p.hood)).toBe(true);
    expect(crowd.every((p) => p.umbrella || p.jacket === palette.raincoat)).toBe(true);
  });

  it('puts warm jackets and beanies on everyone in the snow', () => {
    const crowd = people.map((n) =>
      dress({ ...look, cap: palette.gold }, attireFor('Snow', 'winter'), n),
    );
    for (const p of crowd) {
      expect(p.jacket).toBeDefined();
      expect(p.beanie).toBeDefined();
      expect(p.cap).toBeUndefined();
    }
  });

  it('leaves the look it was given unchanged', () => {
    const before = { ...look };
    dress(look, attireFor('Rain', 'winter'), 1);
    expect(look).toEqual(before);
  });
});
