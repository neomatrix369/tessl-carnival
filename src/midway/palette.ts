import { theme } from '../carnival';

const { colors } = theme;

/**
 * The midway map's daytime palette. Tent reds, creams and golds come from the
 * carnival theme; the sky, grass, paths and other scenery shades only the map
 * uses live here.
 */
export const palette = {
  sky: '#38b4e6',
  skyHigh: '#1f9bd6',
  cloud: '#bfeafc',
  cloudShade: '#94d8f4',
  haze: '#5fc3b8',

  grass: '#a5c43a',
  grassDark: '#8aab2a',
  grassEdge: '#7a9a22',
  grassLight: '#b6d24c',
  path: '#f3e28e',
  pathShade: '#e2cd70',
  hedge: '#6f9a2c',
  hedgeDark: '#5a8122',
  hedgeLight: '#86b236',
  shadow: 'rgba(60, 90, 10, 0.28)',

  red: colors.stripeA,
  redShade: '#b8283a',
  cream: colors.stripeB,
  creamShade: '#e3d9c2',
  gold: colors.accent,
  goldShade: '#e0a91c',
  blue: '#2b8ccc',
  blueShade: '#1f6aa0',
  sky2: colors.water,
  pink: '#f59ac0',
  pinkShade: '#e076a4',
  purple: '#c084fc',
  wood: colors.wood,
  woodDark: '#6b4429',
  woodLight: '#b7834f',
  board: '#c8955b',
  metal: '#e9e4f2',
  metalShade: '#b9b0cc',
  ink: colors.background,
  opening: '#4a2a28',
  closed: '#a99cc4',
  closedShade: '#8a7daa',
  white: '#ffffff',

  skins: ['#f1c27d', '#c68642', '#8d5524', '#e0ac69', '#ffdbac'],
  hairs: ['#3b2219', '#1b1035', '#a55728', '#e6c35c', '#6b4429'],
  shirts: [colors.water, '#7bd389', '#b48ee0', colors.danger, '#2b8ccc', colors.stripeB],
  pants: ['#2d3a6b', '#3b2a4f', '#5a4a3a'],
  jackets: ['#3a5a8c', '#6b3a3a', '#3f6b4a', '#5a4a6b', colors.wood],
  beanies: [colors.stripeA, colors.accent, '#2b8ccc', '#7bd389'],
  umbrellas: [colors.stripeA, '#2b8ccc', colors.accent, '#b48ee0'],
  raincoat: '#f2d22e',
  bunting: [colors.stripeA, colors.accent, '#2b8ccc', colors.stripeB],
  balloons: [colors.stripeA, colors.accent, '#2b8ccc', colors.water, '#f59ac0'],
  star: '#fff8e7',
} as const;

/** The weather's colours: faint rain, snow, mist and lightning, and what each season drops. */
export const weatherColors = {
  rain: 'rgba(200, 225, 245, 0.45)',
  snow: 'rgba(255, 255, 255, 0.8)',
  fog: '#c8d2dc',
  lightning: 'rgba(240, 245, 255, 0.3)',
  leaves: ['#d2691e', '#e0a91c', '#b8402a', '#a0522d'],
  petals: ['#f59ac0', '#fcd4e4', '#ffffff'],
  seed: 'rgba(255, 248, 231, 0.7)',
} as const;

/**
 * The sky at each time of day, and the wash of light laid over the whole map
 * (none at noon). `palette.sky`, `skyHigh` and the clouds are the daytime ones.
 */
export const skies = {
  night: {
    skyHigh: '#0b0a2a',
    sky: '#2a2466',
    cloud: '#4a4680',
    cloudShade: '#383468',
    wash: 'rgba(16, 14, 60, 0.45)',
  },
  dawn: {
    skyHigh: '#6a6fc4',
    sky: '#f6a98a',
    cloud: '#fcd9cc',
    cloudShade: '#e9b3a6',
    wash: 'rgba(250, 150, 120, 0.16)',
  },
  morning: {
    skyHigh: '#4fb0e8',
    sky: '#9fdcf2',
    cloud: '#e4f6fd',
    cloudShade: '#bfe4f4',
    wash: 'rgba(255, 240, 200, 0.06)',
  },
  noon: {
    skyHigh: palette.skyHigh,
    sky: palette.sky,
    cloud: palette.cloud,
    cloudShade: palette.cloudShade,
    wash: 'rgba(0, 0, 0, 0)',
  },
  afternoon: {
    skyHigh: '#2f8fc8',
    sky: '#7cc4e0',
    cloud: '#f3e6c8',
    cloudShade: '#dcc9a0',
    wash: 'rgba(255, 200, 120, 0.08)',
  },
  evening: {
    skyHigh: '#3b2a6b',
    sky: '#f0845a',
    cloud: '#f5b08f',
    cloudShade: '#c97d6a',
    wash: 'rgba(200, 90, 80, 0.24)',
  },
} as const;

/** A wash of colour over the map for each season: blossom, sun, leaves and frost. */
export const seasonWashes = {
  spring: 'rgba(245, 154, 192, 0.08)',
  summer: 'rgba(255, 220, 90, 0.06)',
  autumn: 'rgba(214, 110, 30, 0.16)',
  winter: 'rgba(225, 240, 255, 0.24)',
} as const;

/** The floodlights' masts, their lamps' white-hot glare, and the warm light they lay over the midway. */
export const floodlightColors = {
  mast: '#8a849c',
  mastShade: '#655f78',
  lampOff: palette.metalShade,
  lamp: '#fff4d6',
  glare: 'rgba(255, 250, 238, 1)',
  glareFade: 'rgba(255, 250, 238, 0)',
  light: 'rgba(255, 228, 170, 1)',
  lightSoft: 'rgba(255, 228, 170, 0.45)',
  fade: 'rgba(255, 228, 170, 0)',
} as const;

/** The floodlights' warm light at `strength`, 0 to 1, for shading a pool of it. */
export function floodlightLightAt(strength: number): string {
  return `rgba(255, 228, 170, ${Math.round(strength * 1000) / 1000})`;
}
