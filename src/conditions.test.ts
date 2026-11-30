import { describe, expect, it } from 'vitest';
import {
  conditionsDetails,
  lookUpPlace,
  lookUpWeather,
  placeFromTimeZone,
  shownConditions,
  weatherName,
} from './conditions';

const answer =
  (body: unknown, ok = true) =>
  () =>
    Promise.resolve({ ok, json: async () => body });

describe('placeFromTimeZone', () => {
  it('names the time zone city', () => {
    expect(placeFromTimeZone('Europe/London')).toBe('London');
    expect(placeFromTimeZone('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
  });

  it('has no city for a bare time zone', () => {
    expect(placeFromTimeZone('UTC')).toBeUndefined();
    expect(placeFromTimeZone('Etc/GMT+2')).toBeUndefined();
  });
});

describe('weatherName', () => {
  it('names the weather codes Open-Meteo sends', () => {
    expect(weatherName(0)).toBe('Clear sky');
    expect(weatherName(3)).toBe('Overcast');
    expect(weatherName(45)).toBe('Fog');
    expect(weatherName(63)).toBe('Rain');
    expect(weatherName(75)).toBe('Snow');
    expect(weatherName(95)).toBe('Thunderstorm');
    expect(weatherName(150)).toBe('Unknown');
  });
});

describe('conditionsDetails', () => {
  const now = new Date(2026, 10, 30, 9, 5);

  it('lists the date, time, place, time of day, weather and season', () => {
    const rows = conditionsDetails(
      now,
      { name: 'London, United Kingdom', latitude: 51.5 },
      { name: 'Rain', temperature: 7.4, unit: '°C' },
      'en-GB',
    );
    expect(rows).toEqual([
      { label: 'Date', value: 'Mon, 30 Nov 2026' },
      { label: 'Time', value: '09:05' },
      { label: 'Location', value: 'London, United Kingdom' },
      { label: 'Time of day', value: 'Morning' },
      { label: 'Weather', value: 'Rain, 7°C' },
      { label: 'Season', value: 'Autumn' },
    ]);
  });

  it('says what it does not know, and the southern season', () => {
    const rows = conditionsDetails(now, { name: 'Sydney', latitude: -33.9 }, undefined, 'en-GB');
    expect(rows.find((r) => r.label === 'Weather')?.value).toBe('Unknown');
    expect(rows.find((r) => r.label === 'Season')?.value).toBe('Spring');
    expect(conditionsDetails(now, undefined, undefined)[2].value).toBe('Unknown');
  });
});

describe('lookUpPlace', () => {
  it('picks the result in the same time zone', async () => {
    const place = await lookUpPlace(
      'Europe/London',
      answer({
        results: [
          {
            name: 'London',
            country: 'Canada',
            latitude: 42.98,
            longitude: -81.23,
            timezone: 'America/Toronto',
          },
          {
            name: 'London',
            country: 'United Kingdom',
            latitude: 51.5,
            longitude: -0.13,
            timezone: 'Europe/London',
          },
        ],
      }),
    );
    expect(place).toEqual({ name: 'London, United Kingdom', latitude: 51.5, longitude: -0.13 });
  });

  it('falls back to the time zone city when the lookup fails', async () => {
    expect(await lookUpPlace('Europe/Paris', answer({}, false))).toEqual({ name: 'Paris' });
    expect(await lookUpPlace('Europe/Paris', () => Promise.reject(new Error('offline')))).toEqual({
      name: 'Paris',
    });
    expect(await lookUpPlace('UTC', answer({}))).toBeUndefined();
  });
});

describe('lookUpWeather', () => {
  it('reads the current weather', async () => {
    const weather = await lookUpWeather(
      51.5,
      -0.13,
      answer({
        current: { temperature_2m: 6.8, weather_code: 2 },
        current_units: { temperature_2m: '°C' },
      }),
    );
    expect(weather).toEqual({ name: 'Partly cloudy', temperature: 6.8, unit: '°C' });
  });

  it('has no weather when the lookup fails', async () => {
    expect(await lookUpWeather(0, 0, answer({}, false))).toBeUndefined();
    expect(await lookUpWeather(0, 0, answer({ current: {} }))).toBeUndefined();
  });
});

describe('shownConditions', () => {
  const november = new Date(2026, 10, 30, 22, 0);
  const london = { name: 'London', latitude: 51.5, longitude: -0.1 };
  const rain = { name: 'Rain', temperature: 52, unit: '°F' };

  it("shows the visitor's own weather, season and temperature when nothing is chosen", () => {
    const shown = shownConditions(november, london, rain, {});
    expect(shown).toMatchObject({ weather: 'Rain', season: 'autumn', time: 'night' });
    expect(shown.celsius).toBeCloseTo(11.1, 1);
  });

  it('shows what was chosen, and drops the real temperature', () => {
    expect(shownConditions(november, london, rain, { weather: 'Snow' })).toEqual({
      weather: 'Snow',
      season: 'autumn',
      time: 'night',
      celsius: undefined,
    });
    expect(shownConditions(november, london, rain, { season: 'summer' })).toEqual({
      weather: 'Rain',
      season: 'summer',
      time: 'night',
      celsius: undefined,
    });
  });

  it('shows a chosen time of day, and keeps the real temperature', () => {
    const shown = shownConditions(november, london, rain, { time: 'noon' });
    expect(shown).toMatchObject({ weather: 'Rain', season: 'autumn', time: 'noon' });
    expect(shown.celsius).toBeCloseTo(11.1, 1);
  });

  it('turns the season round south of the equator', () => {
    const sydney = { name: 'Sydney', latitude: -33.9 };
    expect(shownConditions(november, sydney, undefined, {}).season).toBe('spring');
  });
});
