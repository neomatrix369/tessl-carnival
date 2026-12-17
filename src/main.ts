import './style.css';
import {
  buildDetails,
  buildSummary,
  changeDetails,
  shortSha,
  type BuildDetail,
  type BuildInfo,
} from './build-info';
import { applyTheme, bestScore, type CarnivalGame } from './carnival';
import {
  conditionsDetails,
  type ConditionsDetail,
  lookUpPlace,
  lookUpWeather,
  placeFromTimeZone,
  shownConditions,
  type ChosenConditions,
  type Place,
  type Weather,
} from './conditions';
import { registry } from './games';
import { floodlightDetails, floodlights } from './midway/floodlights';
import { startMidway } from './midway/midway';
import { attireFor } from './midway/attire';
import { SEASONS, skyLook, TIMES_OF_DAY, type Season, type TimeOfDay } from './midway/sky';
import { WEATHER_NAMES, weatherLook } from './midway/weather';
import type { BoothSlot } from './midway/world';
import { carnivalLink, REPO_URL, shareLinks } from './share';
import { followSocialBar } from './social-bar';

declare const __BUILD_INFO__: BuildInfo;

applyTheme();
followSocialBar();

const app = document.querySelector<HTMLElement>('#app')!;
let stop: (() => void) | undefined;

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const city = placeFromTimeZone(timeZone);
/** Where the visitor is and their weather, once the lookups come back. */
const conditions: { place?: Place; weather?: Weather } = {
  place: city ? { name: city } : undefined,
};
const conditionsReady = lookUpPlace(timeZone, fetch).then(async (place) => {
  conditions.place = place ?? conditions.place;
  if (place?.latitude !== undefined && place.longitude !== undefined) {
    conditions.weather = await lookUpWeather(place.latitude, place.longitude, fetch);
  }
});

/** Weather, a season and a time of day picked to try out on the midway, kept for this page load. */
const chosen: ChosenConditions = {};

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/**
 * Fills the weather, season and time of day dropdowns, each starting with
 * "Current", and keeps `chosen` in step with them. The Current button goes
 * back to all three.
 */
function setUpConditionsPicker(picker: HTMLElement) {
  const weather = picker.querySelector<HTMLSelectElement>('[name="weather"]')!;
  const when = picker.querySelector<HTMLSelectElement>('[name="season"]')!;
  const time = picker.querySelector<HTMLSelectElement>('[name="time"]')!;
  const current = picker.querySelector<HTMLButtonElement>('.midway-current')!;
  const fill = (select: HTMLSelectElement, values: readonly string[]) => {
    select.replaceChildren(new Option('Current', ''));
    for (const value of values) select.add(new Option(capitalize(value), value));
  };
  fill(weather, WEATHER_NAMES);
  fill(when, SEASONS);
  fill(time, TIMES_OF_DAY);
  const show = () => {
    weather.value = chosen.weather ?? '';
    when.value = chosen.season ?? '';
    time.value = chosen.time ?? '';
    current.disabled =
      chosen.weather === undefined && chosen.season === undefined && chosen.time === undefined;
  };
  weather.addEventListener('change', () => {
    chosen.weather = weather.value || undefined;
    show();
  });
  when.addEventListener('change', () => {
    chosen.season = (when.value || undefined) as Season | undefined;
    show();
  });
  time.addEventListener('change', () => {
    chosen.time = (time.value || undefined) as TimeOfDay | undefined;
    show();
  });
  current.addEventListener('click', () => {
    delete chosen.weather;
    delete chosen.season;
    delete chosen.time;
    show();
  });
  show();
}

/** What the midway shows now: the chosen weather, season and time of day, or the visitor's own. */
const shownNow = () => shownConditions(new Date(), conditions.place, conditions.weather, chosen);

/** The weather to draw on the midway now, for the shown weather and season. */
const weatherNow = () => {
  const shown = shownNow();
  return weatherLook(shown.weather, shown.season);
};

/** The floodlights now, for the shown time of day and how well the weather lets you see. */
const floodlightsNow = () => floodlights(shownNow().time, weatherNow());

/** Fills a badge's list with label and value rows. */
function showDetails(badge: HTMLElement, rows: ConditionsDetail[]) {
  const list = document.createElement('dl');
  for (const row of rows) {
    const pair = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = `${row.label}:`;
    const detail = document.createElement('dd');
    detail.textContent = row.value;
    pair.append(term, detail);
    list.append(pair);
  }
  badge.querySelector('dl')!.replaceWith(list);
}

/** Fills the badge with the date, time, place, weather and season, then the floodlights. */
function showConditions(badge: HTMLElement) {
  showDetails(badge, [
    ...conditionsDetails(new Date(), conditions.place, conditions.weather),
    ...floodlightDetails(floodlightsNow()),
  ]);
}

function bestText(game: CarnivalGame): string {
  const best = bestScore(game.id);
  return best === undefined ? 'No scores yet' : `Best: ${best}`;
}

function renderMidway() {
  document.body.dataset.view = 'midway';
  app.innerHTML = `
    <section class="midway">
      <canvas class="midway-map" aria-label="The carnival midway. Walk up to a booth to play its game."></canvas>
      <p class="midway-help">
        <kbd>WASD</kbd> or <kbd>arrows</kbd> to walk, or click where you want to go.
        <kbd>E</kbd> to play.
        <kbd>[</kbd> <kbd>]</kbd> to turn all the way round, <kbd>-</kbd> <kbd>=</kbd> to tilt, or right-drag.
        <kbd>0</kbd> to reset.
      </p>
      <p class="midway-credit">
        Built with
        <a href="https://tessl.io/?utm_source=carnival&amp;utm_medium=midway-credit&amp;utm_campaign=tessl-carnival" target="_blank" rel="noopener">Tessl</a>
        <span class="midway-links">
          <a href="${REPO_URL}" target="_blank" rel="noopener">Build your own</a>
          <span class="midway-share" hidden>
            · Share on
            <a class="share-x" target="_blank" rel="noopener">X</a>
            or
            <a class="share-linkedin" target="_blank" rel="noopener">LinkedIn</a>
          </span>
        </span>
      </p>
      <nav class="midway-guide" aria-label="Booths">
        <h2>Booths</h2>
        <ul></ul>
      </nav>
      <div class="midway-badges">
        <aside class="midway-conditions" aria-label="Date, time, place, weather and floodlights">
          <dl></dl>
          <div class="midway-picker" role="group" aria-label="Try other weather, seasons and times of day">
            <label>Weather <select name="weather"></select></label>
            <label>Season <select name="season"></select></label>
            <label>Time of day <select name="time"></select></label>
            <button type="button" class="midway-current">Current</button>
          </div>
        </aside>
      </div>
      <div class="booth-card" aria-live="polite" hidden>
        <h2></h2>
        <p class="description"></p>
        <p class="best"></p>
        <a class="play">Play</a>
      </div>
    </section>`;

  const link = carnivalLink(location.href);
  if (link) {
    const share = shareLinks(link);
    app.querySelector<HTMLAnchorElement>('.share-x')!.href = share.x;
    app.querySelector<HTMLAnchorElement>('.share-linkedin')!.href = share.linkedIn;
    app.querySelector<HTMLElement>('.midway-share')!.hidden = false;
  }

  const guide = app.querySelector('.midway-guide ul')!;
  for (const game of registry.all()) {
    const item = document.createElement('li');
    item.innerHTML = `<a href="#/play/${game.id}"><span class="name"></span> <span class="best"></span></a>`;
    item.querySelector('.name')!.textContent = game.name;
    item.querySelector('.best')!.textContent = bestText(game);
    guide.append(item);
  }

  const card = app.querySelector<HTMLElement>('.booth-card')!;
  const showBooth = (booth: BoothSlot | undefined) => {
    const game = booth?.gameId ? registry.get(booth.gameId) : undefined;
    card.hidden = booth === undefined;
    card.classList.toggle('closed', booth !== undefined && !game);
    card.querySelector('h2')!.textContent = game?.name ?? 'Coming soon';
    card.querySelector('.description')!.textContent =
      game?.description ?? 'This booth is waiting for a game. Build one and it opens here.';
    card.querySelector('.best')!.textContent = game ? bestText(game) : '';
    const link = card.querySelector<HTMLAnchorElement>('.play')!;
    link.hidden = !game;
    if (game) link.href = `#/play/${game.id}`;
  };

  const badge = app.querySelector<HTMLElement>('.midway-conditions')!;
  showConditions(badge);
  setUpConditionsPicker(badge.querySelector('.midway-picker')!);
  void conditionsReady.then(() => badge.isConnected && showConditions(badge));
  const clock = setInterval(() => showConditions(badge), 15_000);

  const midway = startMidway(app.querySelector('canvas')!, {
    games: registry.all(),
    onPlay: (gameId) => (location.hash = `#/play/${gameId}`),
    onReach: showBooth,
    sky: () => {
      const shown = shownNow();
      return skyLook(shown.time, shown.season);
    },
    weather: weatherNow,
    floodlights: floodlightsNow,
    attire: () => {
      const shown = shownNow();
      return attireFor(shown.weather, shown.season, shown.celsius);
    },
  });
  stop = () => {
    clearInterval(clock);
    midway.stop();
  };
}

function renderGame(game: CarnivalGame) {
  document.body.dataset.view = 'game';
  app.innerHTML = `
    <section class="game">
      <div class="game-header">
        <a href="#/">← Back to the midway</a>
        <h1></h1>
      </div>
      <canvas></canvas>
    </section>`;
  app.querySelector('h1')!.textContent = game.name;
  stop = game.start(app.querySelector('canvas')!);
}

function route() {
  stop?.();
  stop = undefined;

  const match = location.hash.match(/^#\/play\/([\w-]+)$/);
  const game = match ? registry.get(match[1]) : undefined;
  if (game) renderGame(game);
  else renderMidway();
}

/** A list of build details, with links and times in the reader's own time zone. */
function detailList(rows: BuildDetail[]): HTMLDListElement {
  const list = document.createElement('dl');
  for (const row of rows) {
    const term = document.createElement('dt');
    term.textContent = row.label;
    const detail = document.createElement('dd');
    const value = row.time ? new Date(row.value).toLocaleString() : row.value;
    if (row.href) {
      const link = document.createElement('a');
      link.href = row.href;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = value;
      detail.append(link);
    } else {
      detail.textContent = value;
    }
    if (row.time) detail.title = row.value;
    list.append(term, detail);
  }
  return list;
}

/** The build badge in the corner, and the panel that says where this build came from. */
function renderBuildBadge() {
  const info = __BUILD_INFO__;
  const rows: BuildDetail[] = [
    ...buildDetails(info),
    { label: 'Mode', value: import.meta.env.MODE },
    { label: 'Served from', value: location.host || location.protocol },
  ];
  const badge = document.createElement('aside');
  badge.className = 'build-badge';
  badge.innerHTML = `
    <div class="build-panel" id="build-panel" role="dialog" aria-label="About this build" hidden>
      <h2>About this build</h2>
      <dl></dl>
      <button type="button" class="build-copy">Copy details</button>
    </div>
    <button type="button" class="build-toggle" aria-expanded="false" aria-controls="build-panel">
      <span aria-hidden="true">⚙</span> Build <code></code>
    </button>`;
  badge.querySelector('.build-toggle code')!.textContent = shortSha(info);

  badge.querySelector('dl')!.replaceWith(detailList(rows));

  // Earlier changes start collapsed, showing only what each one does. Opening
  // one shows its commit, message and issue or PR, and closes the one before.
  if (info.history.length > 0) {
    const earlier = document.createElement('section');
    earlier.className = 'build-history';
    const heading = document.createElement('h2');
    heading.textContent = 'Earlier changes';
    earlier.append(heading);
    for (const change of info.history) {
      const item = document.createElement('details');
      item.name = 'build-history';
      const summary = document.createElement('summary');
      summary.textContent = change.title;
      item.append(summary, detailList(changeDetails(change, info.repoUrl)));
      earlier.append(item);
    }
    badge.querySelector('.build-copy')!.after(earlier);
  }

  const panel = badge.querySelector<HTMLElement>('.build-panel')!;
  const toggle = badge.querySelector<HTMLButtonElement>('.build-toggle')!;
  let isOpen = false;
  const setOpen = (open: boolean) => {
    isOpen = open;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!isOpen));
  document.addEventListener('pointerdown', (event) => {
    if (!badge.contains(event.target as Node)) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });

  const copy = badge.querySelector<HTMLButtonElement>('.build-copy')!;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildSummary(rows));
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy failed';
    }
    setTimeout(() => (copy.textContent = 'Copy details'), 1500);
  });

  document.body.append(badge);
}

renderBuildBadge();
window.addEventListener('hashchange', route);
route();
