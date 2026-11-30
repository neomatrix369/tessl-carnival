import { toCelsius } from './midway/attire';
import { season, timeOfDay, type Season, type TimeOfDay } from './midway/sky';

/** Where the visitor is, as near as their time zone says. */
export interface Place {
  name: string;
  latitude?: number;
  longitude?: number;
}

export interface Weather {
  name: string;
  /** Degrees, in `unit`. */
  temperature: number;
  unit: string;
}

/** Weather, a season and a time of day the visitor picked to try out, instead of their own. */
export interface ChosenConditions {
  weather?: string;
  season?: Season;
  time?: TimeOfDay;
}

/** What the midway draws: the chosen weather, season and time of day, or the visitor's own. */
export interface ShownConditions {
  weather?: string;
  season: Season;
  time: TimeOfDay;
  /** The visitor's temperature in °C, only while nothing is chosen in its place. */
  celsius?: number;
}

/** A row of the conditions badge. */
export interface ConditionsDetail {
  label: string;
  value: string;
}

type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/** The city a time zone is named after, e.g. 'America/New_York' → 'New York'. */
export function placeFromTimeZone(timeZone: string): string | undefined {
  if (!timeZone.includes('/') || timeZone.startsWith('Etc/')) return undefined;
  return timeZone.split('/').at(-1)!.replaceAll('_', ' ');
}

/** WMO weather codes, as Open-Meteo reports them. */
const WEATHER: [number, string][] = [
  [0, 'Clear sky'],
  [1, 'Mostly clear'],
  [2, 'Partly cloudy'],
  [3, 'Overcast'],
  [48, 'Fog'],
  [57, 'Drizzle'],
  [67, 'Rain'],
  [77, 'Snow'],
  [82, 'Rain showers'],
  [86, 'Snow showers'],
  [99, 'Thunderstorm'],
];

/** A weather code's name: each name covers the codes up to its own. */
export function weatherName(code: number): string {
  return WEATHER.find(([last]) => code <= last)?.[1] ?? 'Unknown';
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The badge's rows: date, time, place, time of day, weather and season. */
export function conditionsDetails(
  now: Date,
  place: Place | undefined,
  weather: Weather | undefined,
  locale?: string,
): ConditionsDetail[] {
  const hour = now.getHours() + now.getMinutes() / 60;
  return [
    {
      label: 'Date',
      value: now.toLocaleDateString(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    },
    {
      label: 'Time',
      value: now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    },
    { label: 'Location', value: place?.name ?? 'Unknown' },
    { label: 'Time of day', value: capitalize(timeOfDay(hour)) },
    {
      label: 'Weather',
      value: weather
        ? `${weather.name}, ${Math.round(weather.temperature)}${weather.unit}`
        : 'Unknown',
    },
    { label: 'Season', value: capitalize(season(now.getMonth(), place?.latitude)) },
  ];
}

/**
 * The weather, season and time of day the midway shows: what the visitor
 * chose, or else their own. The real temperature only counts while the weather
 * and season are their own, so a chosen season or weather dresses people for
 * that, not for today.
 */
export function shownConditions(
  now: Date,
  place: Place | undefined,
  weather: Weather | undefined,
  chosen: ChosenConditions,
): ShownConditions {
  const own = chosen.weather === undefined && chosen.season === undefined;
  return {
    weather: chosen.weather ?? weather?.name,
    season: chosen.season ?? season(now.getMonth(), place?.latitude),
    time: chosen.time ?? timeOfDay(now.getHours() + now.getMinutes() / 60),
    celsius: own && weather ? toCelsius(weather.temperature, weather.unit) : undefined,
  };
}

/**
 * Finds the time zone's city with Open-Meteo's geocoding, for its country and
 * its latitude. Without a city, or when the lookup fails, says what it can.
 */
export async function lookUpPlace(timeZone: string, get: Fetch): Promise<Place | undefined> {
  const city = placeFromTimeZone(timeZone);
  if (!city) return undefined;
  try {
    const query = new URLSearchParams({ name: city, count: '10', language: 'en' });
    const response = await get(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
    if (!response.ok) return { name: city };
    const { results = [] } = (await response.json()) as {
      results?: {
        name: string;
        country?: string;
        latitude: number;
        longitude: number;
        timezone?: string;
      }[];
    };
    const found = results.find((r) => r.timezone === timeZone) ?? results[0];
    if (!found) return { name: city };
    return {
      name: found.country ? `${found.name}, ${found.country}` : found.name,
      latitude: found.latitude,
      longitude: found.longitude,
    };
  } catch {
    return { name: city };
  }
}

/** The weather now at a place, from Open-Meteo, or undefined when it can't say. */
export async function lookUpWeather(
  latitude: number,
  longitude: number,
  get: Fetch,
): Promise<Weather | undefined> {
  try {
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'temperature_2m,weather_code',
    });
    const response = await get(`https://api.open-meteo.com/v1/forecast?${query}`);
    if (!response.ok) return undefined;
    const data = (await response.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
      current_units?: { temperature_2m?: string };
    };
    const code = data.current?.weather_code;
    const temperature = data.current?.temperature_2m;
    if (code === undefined || temperature === undefined) return undefined;
    return {
      name: weatherName(code),
      temperature,
      unit: data.current_units?.temperature_2m ?? '°C',
    };
  } catch {
    return undefined;
  }
}
