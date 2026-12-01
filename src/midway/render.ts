import { canvasFont, theme } from '../carnival';
import bannerUrl from './aidevcon-banner.png';
import { floodlightAim, floodlightFacing, groundLightStops } from './floodlights';
import { floodlightColors, floodlightLightAt, palette, weatherColors } from './palette';
import {
  applyMatrix,
  facesViewer,
  groundFlatten,
  leanMatrix,
  planeAxis,
  standMatrix,
  type Matrix,
  type View,
} from './view';
import type { Particle, WeatherLook } from './weather';
import {
  CART_KINDS,
  TILE_W,
  toScreen,
  type BoothSlot,
  type MidwayMap,
  type Point,
  type Prop,
  type Rect,
  type Walker,
} from './world';

/**
 * Flat, isometric vector drawing for the midway, in world pixels. The caller
 * sets up the canvas transform for the camera and zoom.
 *
 * Something standing on a turned or tilted midway is drawn inside `standing`,
 * which lays its footprint on the turned ground: its walls, rims and signs
 * turn with the ground and stay upright, and only the faces that look toward
 * the viewer are drawn. Outside `standing`, drawing is in the usual view.
 */

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];

const UNTURNED: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
/** The ground under what's being drawn, from leanMatrix. */
let lean = UNTURNED;
/** Radians the ground under it is turned, clockwise on screen. */
let yaw = 0;
/** How much rounder a circle on the ground looks than in the usual view, from groundFlatten. */
let flat = 1;
/** A drawing mirrored about (x, y) along either axis, for things the same on both sides (see mirrored). */
let mirror = { x: 0, y: 0, flipX: false, flipY: false };

/**
 * Runs `paint` (or a bounds check) for something standing at `foot` (in world
 * pixels) on the ground `ground` from viewMatrix, seen from `view`. The canvas
 * should already be set to standMatrix's transform for the same foot.
 */
export function standing<T>(view: View, ground: Matrix, foot: Point, paint: () => T): T {
  const saved = { lean, yaw, flat };
  lean = leanMatrix(view, ground, foot);
  yaw = view.yaw;
  flat = groundFlatten(view);
  try {
    return paint();
  } finally {
    ({ lean, yaw, flat } = saved);
  }
}

/**
 * Draws something that looks the same from either side, mirrored about the
 * tile position (x, y) so the sides it draws as its front are the ones that
 * face the viewer. Anything only on one side belongs outside, or behind a
 * check of `flipX` and `flipY`.
 */
function mirrored(x: number, y: number, paint: (flipX: boolean, flipY: boolean) => void) {
  const flipX = !faces(1, 0);
  const flipY = !faces(0, 1);
  const saved = mirror;
  mirror = { x, y, flipX, flipY };
  try {
    paint(flipX, flipY);
  } finally {
    mirror = saved;
  }
}

/** A tile position, `z` pixels above the ground, in world pixels. */
function at(x: number, y: number, z = 0): Pt {
  const s = toScreen(mirror.flipX ? 2 * mirror.x - x : x, mirror.flipY ? 2 * mirror.y - y : y);
  const p = applyMatrix(lean, s);
  return [p.x, p.y - z];
}

/** Whether an upright face whose outside points along tile direction (x, y) faces the viewer. */
function faces(x: number, y: number): boolean {
  return facesViewer(lean, mirror.flipX ? -x : x, mirror.flipY ? -y : y);
}

/**
 * A round shadow or patch lying on the ground at `c`, offset by (dx, dy)
 * isometric pixels, with the usual view's radii. It turns and flattens with the ground.
 */
function groundOval(
  ctx: Ctx,
  c: Pt,
  dx: number,
  dy: number,
  rx: number,
  ry: number,
  color: string,
) {
  const x = c[0] + lean.a * dx + lean.c * dy;
  const y = c[1] + lean.b * dx + lean.d * dy;
  oval(ctx, x, y, rx, ry * flat, color);
}

/** Screen size of a one-tile radius circle lying on the ground. */
const ISO_RX = 16 * Math.SQRT2;
const ISO_RY = 8 * Math.SQRT2;

function poly(ctx: Ctx, points: readonly Pt[], color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function stroke(ctx: Ctx, points: readonly Pt[], color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

const lerp = (a: number, b: number, s: number) => a + (b - a) * s;

/** A tile-aligned box, `z` pixels off the ground and `h` pixels tall. */
function box(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  d: number,
  z: number,
  h: number,
  top: string,
  left: string,
  right: string,
) {
  if (h > 0) {
    // Only the sides that face the viewer: two of them, or one seen square on.
    const sides: [boolean, number, number, number, number, string][] = [
      [faces(0, 1), x, y + d, x + w, y + d, left],
      [faces(1, 0), x + w, y + d, x + w, y, right],
      [faces(0, -1), x + w, y, x, y, right],
      [faces(-1, 0), x, y, x, y + d, left],
    ];
    for (const [shown, ax, ay, bx, by, color] of sides) {
      if (shown)
        poly(ctx, [at(ax, ay, z), at(bx, by, z), at(bx, by, z + h), at(ax, ay, z + h)], color);
    }
  }
  poly(
    ctx,
    [at(x, y, z + h), at(x + w, y, z + h), at(x + w, y + d, z + h), at(x, y + d, z + h)],
    top,
  );
}

/** A vertical wall from one ground point to another, in alternating colour strips. */
function stripedWall(
  ctx: Ctx,
  a: Point,
  b: Point,
  z: number,
  h: number,
  strips: number,
  colors: readonly string[],
) {
  for (let i = 0; i < strips; i++) {
    const s0 = i / strips;
    const s1 = (i + 1) / strips;
    const x0 = lerp(a.x, b.x, s0);
    const y0 = lerp(a.y, b.y, s0);
    const x1 = lerp(a.x, b.x, s1);
    const y1 = lerp(a.y, b.y, s1);
    poly(
      ctx,
      [at(x0, y0, z), at(x1, y1, z), at(x1, y1, z + h), at(x0, y0, z + h)],
      colors[i % colors.length],
    );
  }
}

/** A scalloped trim hanging from an edge. */
function scallops(
  ctx: Ctx,
  a: Point,
  b: Point,
  z: number,
  count: number,
  depth: number,
  colors: readonly string[],
) {
  for (let i = 0; i < count; i++) {
    const p0 = at(lerp(a.x, b.x, i / count), lerp(a.y, b.y, i / count), z);
    const p1 = at(lerp(a.x, b.x, (i + 1) / count), lerp(a.y, b.y, (i + 1) / count), z);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + depth * 2, p1[0], p1[1]);
    ctx.closePath();
    ctx.fill();
  }
}

/** Little triangular flags hanging along a line of screen points. */
function flags(ctx: Ctx, points: readonly Pt[], t: number, size = 5, phase = 0) {
  let n = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const flutter = Math.sin(t * 4 + i * 0.9 + phase) * 1.2;
    ctx.fillStyle = palette.bunting[n++ % palette.bunting.length];
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo((x0 + x1) / 2 + flutter, (y0 + y1) / 2 + size * 1.4);
    ctx.closePath();
    ctx.fill();
  }
}

function flag(ctx: Ctx, x: number, y: number, t: number, color: string, size = 1) {
  stroke(
    ctx,
    [
      [x, y],
      [x, y - 14 * size],
    ],
    palette.metalShade,
    1.2,
  );
  const wave = Math.sin(t * 5 + x * 0.1) * 1.5 * size;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 14 * size);
  ctx.quadraticCurveTo(x + 6 * size, y - 16 * size + wave, x + 12 * size, y - 14 * size);
  ctx.lineTo(x + 9 * size, y - 11 * size + wave * 0.5);
  ctx.lineTo(x + 12 * size, y - 8 * size);
  ctx.quadraticCurveTo(x + 6 * size, y - 10 * size + wave, x, y - 8 * size);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws on a vertical plane along the x axis, facing down-left in the usual
 * view, so signs sit in the scene and turn with the ground. Seen from behind
 * it reads the right way round, as a sign painted on both sides does. Local
 * x runs along the plane, local y down.
 */
function onPlane(ctx: Ctx, origin: Pt, paint: () => void) {
  const axis = planeAxis(lean, true);
  ctx.save();
  ctx.transform(axis.x, axis.y, 0, 1, origin[0], origin[1]);
  paint();
  ctx.restore();
}

/** A wooden sign with text, in plane-local coordinates centred on (0, 0). */
function signBoard(
  ctx: Ctx,
  text: string,
  width: number,
  height: number,
  colors: { board: string; edge: string; text: string },
  glow = false,
) {
  ctx.fillStyle = colors.edge;
  ctx.beginPath();
  ctx.roundRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4, 4);
  ctx.fill();
  ctx.fillStyle = colors.board;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, 3);
  ctx.fill();
  if (glow) {
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.font = canvasFont('small', 'bold');
  const fit = Math.min(
    (height * 0.62) / theme.font.small,
    (width - 8) / ctx.measureText(text).width,
  );
  ctx.save();
  ctx.scale(fit, fit);
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

// ── Ground ────────────────────────────────────────────────────────────────

/** The world-pixel height of the horizon; the field runs off to it. */
export const HORIZON = -24;

function hash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rectPoints(r: Rect, lift = 0): Pt[] {
  return [
    at(r.x, r.y, lift),
    at(r.x + r.w, r.y, lift),
    at(r.x + r.w, r.y + r.h, lift),
    at(r.x, r.y + r.h, lift),
  ];
}

/** The world-pixel box the pre-drawn ground layer covers. */
export function groundBounds(map: MidwayMap): Box {
  return {
    left: -map.height * 16 - 64,
    right: map.width * 16 + 64,
    top: -64,
    bottom: (map.width + map.height) * 8 + 4,
  };
}

/**
 * The open field round the midway, filling the view from the horizon down,
 * or, with `everywhere`, filling all of it, for when the midway is turned and
 * the horizon could be on any side.
 */
export function drawField(ctx: Ctx, view: Box, everywhere = false) {
  const horizon = everywhere ? Math.min(HORIZON, view.top - 6) : HORIZON;
  ctx.fillStyle = palette.haze;
  ctx.fillRect(view.left, horizon, view.right - view.left, 6);
  ctx.fillStyle = palette.grass;
  ctx.fillRect(view.left, horizon + 6, view.right - view.left, Math.max(0, view.bottom - horizon));
}

/**
 * The most pixels the ground layer may use. Safari refuses canvases over
 * 16,777,216 pixels, and a long midway on a sharp screen would pass that.
 */
const MAX_GROUND_PIXELS = 16_000_000;

export interface GroundLayer {
  canvas: HTMLCanvasElement;
  /** Device pixels per world pixel the layer was drawn at. */
  scale: number;
}

/**
 * Draws the parts of the ground that never change and lie flat on it (the
 * grass and paths) once, onto an off-screen canvas covering
 * groundBounds(map). It uses `scale` device pixels per world pixel, or less
 * when that would make the canvas too big, so its size stays bounded however
 * long the midway grows.
 */
export function drawGroundLayer(map: MidwayMap, wanted: number): GroundLayer {
  const bounds = groundBounds(map);
  const area = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
  const scale = Math.min(wanted, Math.sqrt(MAX_GROUND_PIXELS / area));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((bounds.right - bounds.left) * scale);
  canvas.height = Math.ceil((bounds.bottom - bounds.top) * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, -bounds.left * scale, -bounds.top * scale);

  // Lighter plots of grass inside the hedge, raised a little above the paths.
  poly(ctx, rectPoints({ x: 0, y: 0, w: map.width, h: map.height }), palette.grassLight);
  for (const path of map.paths) poly(ctx, rectPoints(path, 3), palette.grassEdge);
  for (const path of map.paths) poly(ctx, rectPoints(path), palette.path);

  // Tufts of grass.
  ctx.strokeStyle = palette.grassDark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (map.ground[y * map.width + x] !== 'grass' || hash(x, y) > 0.5) continue;
      const [px, py] = at(x + hash(x, y, 1), y + hash(x, y, 2));
      ctx.moveTo(px - 2, py - 2);
      ctx.lineTo(px, py);
      ctx.lineTo(px + 2, py - 3);
    }
  }
  ctx.stroke();
  return { canvas, scale };
}

// ── Trees and the hedge, which stand up off the ground ────────────────────

/**
 * Something just outside the midway or on its edge, such as a tree or a piece
 * of hedge. `out` is the tile direction from the midway out to its side.
 */
export interface Outside {
  out: Point;
}

/** Where the trees stand out in the field behind the midway, in tiles. */
export function fieldTrees(map: MidwayMap): (Point & Outside)[] {
  const trees: (Point & Outside)[] = [];
  for (let i = 0; i < map.width; i += 2)
    trees.push({ x: i + 0.5 + hash(i, 1) * 0.6, y: -1.4 - hash(i, 2), out: { x: 0, y: -1 } });
  for (let i = 2; i < map.height; i += 2)
    trees.push({ x: -1.4 - hash(1, i), y: i + 0.5 + hash(2, i) * 0.6, out: { x: -1, y: 0 } });
  return trees;
}

/** The box a tree at a tile position is drawn in. */
export function treeBounds(spot: Point): Box {
  const [x, y] = at(spot.x, spot.y);
  return { left: x - 12, right: x + 16, top: y - 36, bottom: y + 6 * flat };
}

export function drawTree(ctx: Ctx, spot: Point) {
  const [px, py] = at(spot.x, spot.y);
  groundOval(ctx, [px, py], 4, 1, 12, 5, palette.shadow);
  poly(
    ctx,
    [
      [px - 1.5, py],
      [px + 1.5, py],
      [px + 1.5, py - 12],
      [px - 1.5, py - 12],
    ],
    palette.woodDark,
  );
  oval(ctx, px, py - 20, 11, 11, palette.hedgeDark);
  oval(ctx, px - 2, py - 22, 9, 9, palette.hedge);
  oval(ctx, px - 4, py - 25, 4, 4, palette.hedgeLight);
}

const HEDGE_HEIGHT = 9;
const HEDGE_INSET = 0.15;

/**
 * The hedge round the midway, a tile at a time, so each piece takes its
 * place among everything else from whichever side it's seen. The gap in the
 * front is the gate's.
 */
export function hedgePieces(map: MidwayMap): (Rect & Outside)[] {
  const h = map.height - 1;
  const runs: (Rect & Outside)[] = [
    { x: 0, y: 0, w: map.width, h: 1, out: { x: 0, y: -1 } },
    { x: 0, y: 1, w: 1, h: map.height - 1, out: { x: -1, y: 0 } },
    { x: map.width - 1, y: 1, w: 1, h: map.height - 1, out: { x: 1, y: 0 } },
    { x: 1, y: h, w: map.avenueX - 1, h: 1, out: { x: 0, y: 1 } },
    { x: map.avenueX + 2, y: h, w: map.width - map.avenueX - 3, h: 1, out: { x: 0, y: 1 } },
  ];
  const pieces: (Rect & Outside)[] = [];
  for (const run of runs) {
    const along = run.w >= run.h;
    const length = along ? run.w : run.h;
    for (let i = 0; i < length; i++) {
      const start = i === 0 ? HEDGE_INSET : 0;
      const size = 1 - start - (i === length - 1 ? HEDGE_INSET : 0);
      const across = 1 - 2 * HEDGE_INSET;
      pieces.push(
        along
          ? { x: run.x + i + start, y: run.y + HEDGE_INSET, w: size, h: across, out: run.out }
          : { x: run.x + HEDGE_INSET, y: run.y + i + start, w: across, h: size, out: run.out },
      );
    }
  }
  return pieces;
}

/** The spot on the ground under the middle of a piece of hedge. */
export function hedgeFoot(piece: Rect): Point {
  return toScreen(piece.x + piece.w / 2, piece.y + piece.h / 2);
}

export function hedgeBounds(piece: Rect): Box {
  return footprintBounds(piece.x, piece.y, piece.w, piece.h, HEDGE_HEIGHT, 1);
}

export function drawHedge(ctx: Ctx, piece: Rect) {
  box(
    ctx,
    piece.x,
    piece.y,
    piece.w,
    piece.h,
    0,
    HEDGE_HEIGHT,
    palette.hedgeLight,
    palette.hedge,
    palette.hedgeDark,
  );
}

// ── Round things: tents, the big top, the carousel ────────────────────────

interface Stripes {
  a: string;
  aShade: string;
  b: string;
  bShade: string;
}

const RED: Stripes = {
  a: palette.red,
  aShade: palette.redShade,
  b: palette.cream,
  bShade: palette.creamShade,
};
const GOLD: Stripes = {
  a: palette.gold,
  aShade: palette.goldShade,
  b: palette.cream,
  bShade: palette.creamShade,
};
const BLUE: Stripes = {
  a: palette.blue,
  aShade: palette.blueShade,
  b: palette.cream,
  bShade: palette.creamShade,
};
const TENT_COLORS = [GOLD, BLUE, BLUE, RED] as const;

/**
 * A point on a circle round `c` lying `z` pixels up. `angle` is on screen:
 * 0 is screen-right and PI / 2 the front, nearest the viewer. Something fixed
 * to the ground adds `yaw`, so it turns with it.
 */
function rimPoint(c: Pt, r: number, angle: number, z: number): Pt {
  return [c[0] + Math.cos(angle) * r * ISO_RX, c[1] + Math.sin(angle) * r * ISO_RY * flat - z];
}

/** The front half of a striped cylinder, its stripes turning with the ground. */
function cylinder(ctx: Ctx, c: Pt, r: number, z: number, h: number, colors: Stripes, count = 16) {
  const step = (Math.PI * 2) / count;
  for (let k = 0; k < count; k++) {
    const start = (((yaw + k * step) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // A stripe can run past a full turn, so its end is at the start of the front.
    for (const from of [start, start - Math.PI * 2]) {
      const a0 = Math.max(0, from);
      const a1 = Math.min(Math.PI, from + step);
      if (a1 <= a0) continue;
      const points: Pt[] = [];
      for (let i = 0; i <= 4; i++) points.push(rimPoint(c, r, lerp(a0, a1, i / 4), z));
      for (let i = 4; i >= 0; i--) points.push(rimPoint(c, r, lerp(a0, a1, i / 4), z + h));
      const shade = (a0 + a1) / 2 < Math.PI * 0.35;
      poly(
        ctx,
        points,
        k % 2 === 0 ? (shade ? colors.aShade : colors.a) : shade ? colors.bShade : colors.b,
      );
    }
  }
}

/** A striped, slightly domed cone roof. `turn` spins the stripes. */
function dome(
  ctx: Ctx,
  c: Pt,
  r: number,
  z: number,
  h: number,
  colors: Stripes,
  turn = 0,
  count = 16,
) {
  const apex: Pt = [c[0], c[1] - z - h];
  const wedges = Array.from({ length: count }, (_, k) => {
    const a0 = yaw + turn + (k / count) * Math.PI * 2;
    const a1 = yaw + turn + ((k + 1) / count) * Math.PI * 2;
    return { k, a0, a1, mid: (a0 + a1) / 2 };
  }).sort((p, q) => Math.sin(p.mid) - Math.sin(q.mid));
  for (const { k, a0, a1, mid } of wedges) {
    const control = (angle: number) => rimPoint(c, r * 0.92, angle, z + h * 0.6);
    const start = rimPoint(c, r, a0, z);
    const end = rimPoint(c, r, a1, z);
    const c0 = control(a0);
    const c1 = control(a1);
    ctx.beginPath();
    ctx.moveTo(apex[0], apex[1]);
    ctx.quadraticCurveTo(c0[0], c0[1], start[0], start[1]);
    for (let i = 1; i <= 3; i++) {
      const p = rimPoint(c, r, lerp(a0, a1, i / 3), z);
      ctx.lineTo(p[0], p[1]);
    }
    ctx.lineTo(end[0], end[1]);
    ctx.quadraticCurveTo(c1[0], c1[1], apex[0], apex[1]);
    const shade = Math.cos(mid) > 0.45;
    ctx.fillStyle =
      k % 2 === 0 ? (shade ? colors.aShade : colors.a) : shade ? colors.bShade : colors.b;
    ctx.fill();
  }
}

/** Scallops round the front of a circle. */
function scallopRing(
  ctx: Ctx,
  c: Pt,
  r: number,
  z: number,
  count: number,
  depth: number,
  colors: readonly string[],
) {
  for (let k = 0; k < count; k++) {
    const a0 = (k / count) * Math.PI;
    const a1 = ((k + 1) / count) * Math.PI;
    const p0 = rimPoint(c, r, a0, z);
    const p1 = rimPoint(c, r, a1, z);
    const m = rimPoint(c, r * 1.02, (a0 + a1) / 2, z - depth * 2);
    ctx.fillStyle = colors[k % colors.length];
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(m[0], m[1], p1[0], p1[1]);
    ctx.closePath();
    ctx.fill();
  }
}

function ringFlags(ctx: Ctx, c: Pt, r: number, z: number, t: number, count = 14) {
  const points: Pt[] = [];
  for (let i = 0; i <= count; i++) {
    const angle = 0.08 + (i / count) * (Math.PI - 0.16);
    points.push(rimPoint(c, r, angle, z));
  }
  flags(ctx, points, t, 3.5);
}

function knob(ctx: Ctx, x: number, y: number) {
  oval(ctx, x, y, 3, 3, palette.gold);
  oval(ctx, x - 1, y - 1, 1.2, 1.2, palette.cream);
}

function roundTent(
  ctx: Ctx,
  cx: number,
  cy: number,
  r: number,
  wall: number,
  roof: number,
  colors: Stripes,
  t: number,
  flagColor: string = palette.gold,
) {
  const c = at(cx, cy);
  groundOval(ctx, c, 8, 4, r * ISO_RX * 1.15, r * ISO_RY * 1.15, palette.shadow);
  cylinder(ctx, c, r, 0, wall, colors);
  // The door, with its curtains tied back, when it's on the side we can see.
  const front = Math.PI / 2 + yaw;
  if (Math.sin(front) > 0.3) {
    const door: Pt[] = [];
    for (let i = 0; i <= 6; i++)
      door.push(rimPoint(c, r, lerp(front - 0.24, front + 0.24, i / 6), 0));
    const top = rimPoint(c, r, front, wall * 0.85);
    poly(
      ctx,
      [...door, [door[6][0], top[1] + 6], [top[0], top[1]], [door[0][0], top[1] + 6]],
      palette.opening,
    );
    stroke(ctx, [door[0], [door[0][0] + 2, top[1] + 8], [top[0], top[1]]], palette.gold, 2);
    stroke(ctx, [door[6], [door[6][0] - 2, top[1] + 8], [top[0], top[1]]], palette.gold, 2);
  }

  scallopRing(ctx, c, r * 1.02, wall, 10, 3, [colors.a, colors.b]);
  dome(ctx, c, r * 1.12, wall, roof, colors);
  scallopRing(ctx, c, r * 1.12, wall, 12, 4, [colors.a, colors.b]);
  ringFlags(ctx, c, r * 1.05, wall + 2, t);
  const apex = c[1] - wall - roof;
  knob(ctx, c[0], apex);
  flag(ctx, c[0], apex - 2, t, flagColor);
}

function bigTop(ctx: Ctx, prop: Prop, t: number) {
  const cx = prop.x + prop.w / 2;
  const cy = prop.y + prop.h / 2;
  roundTent(ctx, cx, cy, 1.9, 38, 46, RED, t, palette.red);
  const c = at(cx, cy);
  // A second ring of bunting, and gold lights round the wall.
  ringFlags(ctx, c, 1.5, 38 + 22, t, 12);
  for (let i = 0; i < 9; i++) {
    const angle = 0.2 + (i / 8) * (Math.PI - 0.4);
    const p = rimPoint(c, 1.92, angle, 10);
    oval(ctx, p[0], p[1], 1.4, 1.4, Math.sin(t * 4 + i) > 0 ? palette.gold : palette.cream);
  }
}

function carousel(ctx: Ctx, prop: Prop, t: number) {
  const cx = prop.x + prop.w / 2;
  const cy = prop.y + prop.h / 2;
  const c = at(cx, cy);
  const turn = t * 0.5;
  const r = 1.75;
  groundOval(ctx, c, 8, 4, r * ISO_RX * 1.1, r * ISO_RY * 1.1, palette.shadow);
  cylinder(ctx, c, r, 0, 6, RED, 24);
  groundOval(ctx, [c[0], c[1] - 6], 0, 0, r * ISO_RX, r * ISO_RY, palette.pink);
  groundOval(ctx, [c[0], c[1] - 6], 0, 0, r * ISO_RX * 0.82, r * ISO_RY * 0.82, palette.pinkShade);

  const roofZ = 46;
  const horses = Array.from({ length: 8 }, (_, i) => {
    const angle = yaw + turn + (i / 8) * Math.PI * 2;
    return { i, angle, base: rimPoint(c, r * 0.72, angle, 6) };
  });
  const drawHorse = ({ i, angle, base }: (typeof horses)[number]) => {
    const bob = Math.sin(t * 3 + i * 1.4) * 3;
    const [x, y] = base;
    stroke(
      ctx,
      [
        [x, y],
        [x, y - (roofZ - 6) + (Math.sin(angle) * r * ISO_RY * flat) / 4],
      ],
      palette.gold,
      1.4,
    );
    const facing = Math.cos(angle + Math.PI / 2) < 0 ? -1 : 1;
    const color = i % 2 ? palette.cream : palette.woodLight;
    const hy = y - 16 + bob;
    oval(ctx, x, hy, 6, 3.2, color);
    poly(
      ctx,
      [
        [x + facing * 4, hy - 1],
        [x + facing * 7, hy - 7],
        [x + facing * 9, hy - 6],
        [x + facing * 6, hy + 1],
      ],
      color,
    );
    stroke(
      ctx,
      [
        [x - 4, hy + 2],
        [x - 5, hy + 7],
      ],
      color,
      1.4,
    );
    stroke(
      ctx,
      [
        [x + 4, hy + 2],
        [x + 5, hy + 7],
      ],
      color,
      1.4,
    );
    poly(
      ctx,
      [
        [x - 2, hy - 3],
        [x + 2, hy - 3],
        [x + 1, hy - 1],
        [x - 1, hy - 1],
      ],
      palette.red,
    );
  };
  horses.filter((h) => Math.sin(h.angle) < 0).forEach(drawHorse);
  const column = rimPoint(c, 0, 0, 6);
  poly(
    ctx,
    [
      [column[0] - 5, column[1]],
      [column[0] + 5, column[1]],
      [column[0] + 5, c[1] - roofZ],
      [column[0] - 5, c[1] - roofZ],
    ],
    palette.gold,
  );
  poly(
    ctx,
    [
      [column[0] - 2, column[1]],
      [column[0] + 2, column[1]],
      [column[0] + 2, c[1] - roofZ],
      [column[0] - 2, c[1] - roofZ],
    ],
    palette.red,
  );
  horses.filter((h) => Math.sin(h.angle) >= 0).forEach(drawHorse);

  dome(ctx, c, r * 1.15, roofZ, 26, RED, turn);
  scallopRing(ctx, c, r * 1.15, roofZ, 14, 4, [palette.red, palette.cream]);
  ringFlags(ctx, c, r * 1.05, roofZ - 6, t, 16);
  knob(ctx, c[0], c[1] - roofZ - 26);
  flag(ctx, c[0], c[1] - roofZ - 28, t, palette.gold);
}

// ── Square things ─────────────────────────────────────────────────────────

/**
 * A tent with a ridged roof running along the x axis, the same from either
 * side but for its door, on the gable at the high-x end.
 */
function peakedTent(ctx: Ctx, prop: Prop, t: number) {
  mirrored(prop.x + prop.w / 2, prop.y + prop.h / 2, (flipX) =>
    peakedTentSides(ctx, prop, t, !flipX),
  );
}

/** The peaked tent as seen from its door's corner, with the door when `door` is set. */
function peakedTentSides(ctx: Ctx, prop: Prop, t: number, door: boolean) {
  const colors = prop.variant % 2 === 0 ? BLUE : RED;
  const x0 = prop.x + 0.2;
  const x1 = prop.x + prop.w - 0.2;
  const y0 = prop.y + 0.25;
  const y1 = prop.y + prop.h - 0.25;
  const ym = (y0 + y1) / 2;
  const wall = 24;
  const roof = 26;
  const eave = 0.18;

  poly(ctx, rectPoints({ x: x0 + 0.3, y: y0 + 0.3, w: x1 - x0, h: y1 - y0 }), palette.shadow);
  // The back of the roof, mostly hidden behind the front.
  poly(
    ctx,
    [
      at(x0 - 0.1, y0 - eave, wall - 3),
      at(x1 + 0.1, y0 - eave, wall - 3),
      at(x1 + 0.1, ym, wall + roof),
      at(x0 - 0.1, ym, wall + roof),
    ],
    colors.aShade,
  );

  // The gable end, striped up to the roof line.
  const strips = 10;
  const half = (y1 - y0) / 2;
  const height = (y: number) => wall + roof * (1 - Math.abs(y - ym) / half);
  for (let i = 0; i < strips; i++) {
    const ya = lerp(y1, y0, i / strips);
    const yb = lerp(y1, y0, (i + 1) / strips);
    const points: Pt[] = [at(x1, ya, 0), at(x1, yb, 0), at(x1, yb, height(yb))];
    if ((ya - ym) * (yb - ym) < 0) points.push(at(x1, ym, height(ym)));
    points.push(at(x1, ya, height(ya)));
    poly(ctx, points, i % 2 === 0 ? colors.aShade : colors.bShade);
  }
  stripedWall(ctx, { x: x0, y: y1 }, { x: x1, y: y1 }, 0, wall, 14, [colors.a, colors.b]);
  // The entrance, on the gable end.
  if (door) {
    const opening = [
      at(x1, ym + 0.35, 0),
      at(x1, ym - 0.35, 0),
      at(x1, ym - 0.2, wall * 0.8),
      at(x1, ym, wall * 0.95),
      at(x1, ym + 0.2, wall * 0.8),
    ];
    poly(ctx, opening, palette.opening);
    stroke(ctx, [opening[0], opening[4], opening[3]], palette.gold, 1.6);
    stroke(ctx, [opening[1], opening[2], opening[3]], palette.gold, 1.6);
  }

  // The front of the roof.
  const roofStrips = 12;
  for (let i = 0; i < roofStrips; i++) {
    const xa = lerp(x0 - 0.1, x1 + 0.1, i / roofStrips);
    const xb = lerp(x0 - 0.1, x1 + 0.1, (i + 1) / roofStrips);
    poly(
      ctx,
      [
        at(xa, y1 + eave, wall - 3),
        at(xb, y1 + eave, wall - 3),
        at(xb, ym, wall + roof),
        at(xa, ym, wall + roof),
      ],
      i % 2 === 0 ? colors.a : colors.b,
    );
  }
  poly(
    ctx,
    [
      at(x1 + 0.1, y1 + eave, wall - 3),
      at(x1 + 0.1, ym, wall + roof),
      at(x1 + 0.1, ym, wall + roof - 2),
      at(x1 + 0.1, y1 + eave, wall - 5),
    ],
    colors.aShade,
  );
  scallops(ctx, { x: x0 - 0.1, y: y1 + eave }, { x: x1 + 0.1, y: y1 + eave }, wall - 3, 12, 3, [
    colors.a,
    colors.b,
  ]);
  const eaveLine: Pt[] = [];
  for (let i = 0; i <= 16; i++) eaveLine.push(at(lerp(x0, x1, i / 16), y1 + eave, wall - 7));
  flags(ctx, eaveLine, t, 3.5, prop.x);
  const ridgeFront = at(x1 + 0.1, ym, wall + roof);
  const ridgeBack = at(x0 - 0.1, ym, wall + roof);
  flag(ctx, ridgeBack[0], ridgeBack[1], t, palette.gold);
  flag(ctx, ridgeFront[0], ridgeFront[1], t + 1, palette.red);
}

function wheel(ctx: Ctx, x: number, y: number, r: number) {
  oval(ctx, x, y, r, r, palette.woodDark);
  oval(ctx, x, y, r * 0.65, r * 0.65, palette.gold);
  oval(ctx, x, y, r * 0.25, r * 0.25, palette.woodDark);
}

/** A circus wagon, the same on both sides. */
function wagon(ctx: Ctx, prop: Prop) {
  mirrored(prop.x + prop.w / 2, prop.y + prop.h / 2, () => wagonSides(ctx, prop));
}

function wagonSides(ctx: Ctx, prop: Prop) {
  const body =
    prop.variant % 2 === 0
      ? { top: palette.red, left: palette.red, right: palette.redShade }
      : { top: palette.blue, left: palette.blue, right: palette.blueShade };
  const x = prop.x + 0.1;
  const y = prop.y + 0.1;
  const w = prop.w - 0.2;
  const d = prop.h - 0.25;
  poly(ctx, rectPoints({ x: x + 0.3, y: y + 0.3, w, h: d }), palette.shadow);
  box(ctx, x, y, w, d, 7, 24, body.top, body.left, body.right);
  // Cage bars along the side.
  for (let i = 1; i < 14; i++) {
    const bx = lerp(x + 0.3, x + w - 0.3, i / 14);
    stroke(ctx, [at(bx, y + d, 11), at(bx, y + d, 27)], palette.cream, 1.4);
  }
  poly(
    ctx,
    [
      at(x + 0.25, y + d, 11),
      at(x + w - 0.25, y + d, 11),
      at(x + w - 0.25, y + d, 12.5),
      at(x + 0.25, y + d, 12.5),
    ],
    palette.gold,
  );
  box(
    ctx,
    x - 0.05,
    y - 0.05,
    w + 0.1,
    d + 0.1,
    31,
    3,
    palette.gold,
    palette.goldShade,
    palette.goldShade,
  );
  // A gold crest on the side, and the wheels.
  const crest = at(x + w / 2, y + d, 33);
  oval(ctx, crest[0], crest[1] - 2, 7, 4, palette.gold);
  for (const wx of [x + 0.45, x + w - 0.45]) {
    const p = at(wx, y + d + 0.02, 6);
    wheel(ctx, p[0], p[1], 6);
  }
}

function person(
  ctx: Ctx,
  x: number,
  y: number,
  look: Look,
  options: { swing?: number; back?: boolean; dir?: number; player?: boolean; t?: number } = {},
) {
  const swing = options.swing ?? 0;
  const dir = options.dir ?? 1;
  oval(ctx, x, y, 5, 2, palette.shadow);
  if (options.player) {
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const side of [-1, 1]) {
    const foot: Pt = [x + side * 1.6 - side * swing * 1.6, y - 1];
    const hip: Pt = [x + side * 1.6, y - 8];
    stroke(ctx, [hip, foot], look.shorts ? look.skin : look.pants, 2.6);
    if (look.shorts) stroke(ctx, [hip, [lerp(hip[0], foot[0], 0.4), y - 5]], look.pants, 2.8);
  }
  ctx.fillStyle = look.jacket ?? look.shirt;
  ctx.beginPath();
  if (look.jacket) ctx.roundRect(x - 4.4, y - 16.8, 8.8, 12.3, 3);
  else ctx.roundRect(x - 4, y - 16.5, 8, 9.5, 3);
  ctx.fill();
  if (look.jacket && look.jacket !== look.shirt && !look.hood) {
    // The shirt shows at the open front of a jacket.
    stroke(
      ctx,
      [
        [x, y - 16],
        [x, y - 9],
      ],
      look.shirt,
      1.6,
    );
  }
  const arm = look.sleeves ?? look.skin;
  stroke(
    ctx,
    [
      [x - 4, y - 15],
      [x - 5 - swing, y - 9],
    ],
    arm,
    2,
  );
  if (look.umbrella) {
    // The far arm holds the umbrella's handle up.
    stroke(
      ctx,
      [
        [x + 4, y - 15],
        [x + 5, y - 19],
      ],
      arm,
      2,
    );
    stroke(
      ctx,
      [
        [x + 5, y - 18],
        [x + 3, y - 33],
      ],
      palette.ink,
      0.8,
    );
  } else {
    stroke(
      ctx,
      [
        [x + 4, y - 15],
        [x + 5 + swing, y - 9],
      ],
      arm,
      2,
    );
  }
  oval(ctx, x, y - 20.5, 4, 4, look.skin);
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  if (options.back) ctx.arc(x, y - 20.8, 4.2, 0, Math.PI * 2);
  else ctx.arc(x, y - 21, 4.2, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  if (!options.back) {
    oval(ctx, x - 1.5 + dir, y - 20.3, 0.6, 0.7, palette.ink);
    oval(ctx, x + 1.5 + dir, y - 20.3, 0.6, 0.7, palette.ink);
  }
  if (look.hood) {
    ctx.fillStyle = look.jacket ?? look.shirt;
    ctx.beginPath();
    ctx.arc(x, y - 21, 5, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    if (!options.back) oval(ctx, x, y - 20.3, 3.2, 3.2, look.skin);
    if (!options.back) {
      oval(ctx, x - 1.2 + dir, y - 20.3, 0.6, 0.7, palette.ink);
      oval(ctx, x + 1.2 + dir, y - 20.3, 0.6, 0.7, palette.ink);
    }
  }
  if (look.beanie) {
    ctx.fillStyle = look.beanie;
    ctx.beginPath();
    ctx.arc(x, y - 21.6, 4.5, Math.PI, Math.PI * 2);
    ctx.fill();
    oval(ctx, x, y - 26.4, 1.4, 1.4, palette.cream);
  }
  if (look.umbrella) {
    ctx.fillStyle = look.umbrella;
    ctx.beginPath();
    ctx.ellipse(x + 3, y - 33, 10, 5.5, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    oval(ctx, x + 3, y - 38.8, 0.9, 0.9, palette.ink);
  }
  if (look.cap) {
    ctx.fillStyle = look.cap;
    ctx.beginPath();
    ctx.arc(x, y - 22, 4.4, Math.PI, Math.PI * 2);
    ctx.fill();
    if (!options.back)
      poly(
        ctx,
        [
          [x, y - 22.5],
          [x + dir * 7, y - 22.5],
          [x + dir * 7, y - 21.3],
          [x, y - 21.3],
        ],
        look.cap,
      );
  }
  if (options.player) {
    // Above the umbrella, when there is one.
    const hop = Math.sin((options.t ?? 0) * 5) * 1.5 - (look.umbrella ? 10 : 0);
    poly(
      ctx,
      [
        [x - 4, y - 34 + hop],
        [x + 4, y - 34 + hop],
        [x, y - 29 + hop],
      ],
      palette.gold,
    );
  }
}

function cart(ctx: Ctx, prop: Prop, t: number) {
  const kind = prop.variant % CART_KINDS.length;
  const x = prop.x + 0.18;
  const y = prop.y + 0.3;
  const w = 0.64;
  const d = 0.45;
  const look = visitorLook(prop.x + prop.y);
  // The vendor stands behind the cart, on its low-y side, so from that side
  // they stand in front of it.
  const vendor = at(prop.x + 0.5, prop.y + 0.12);
  const drawVendor = () =>
    person(ctx, vendor[0], vendor[1], { ...look, shirt: palette.cream, cap: palette.red });
  const vendorInFront = !faces(0, 1);
  if (!vendorInFront) drawVendor();
  mirrored(x + w / 2, y + d / 2, () => cartBody(ctx, t, kind, x, y, w, d));
  if (vendorInFront) drawVendor();

  // A little sign above it all.
  const sign = at(prop.x + 0.5, prop.y + 0.5, kind === 2 ? 50 : 42);
  onPlane(ctx, sign, () =>
    signBoard(ctx, CART_KINDS[kind].toUpperCase(), 30, 9, {
      board: palette.board,
      edge: palette.woodDark,
      text: palette.ink,
    }),
  );
}

/** A cart's body and what's on top, the same on both sides. */
function cartBody(ctx: Ctx, t: number, kind: number, x: number, y: number, w: number, d: number) {
  poly(ctx, rectPoints({ x: x + 0.15, y: y + 0.15, w, h: d }), palette.shadow);

  const body =
    kind === 0
      ? { top: palette.cream, left: palette.red, right: palette.redShade }
      : kind === 1
        ? { top: palette.cream, left: palette.pink, right: palette.pinkShade }
        : { top: palette.cream, left: palette.blue, right: palette.blueShade };
  box(ctx, x, y, w, d, 5, 14, body.top, body.left, body.right);
  stripedWall(ctx, { x, y: y + d }, { x: x + w, y: y + d }, 9, 3, 6, [palette.cream, body.left]);
  const wheelAt = at(x + w * 0.3, y + d + 0.02, 5);
  wheel(ctx, wheelAt[0], wheelAt[1], 5);
  const top = at(x + w / 2, y + d / 2, 19);

  if (kind === 0) {
    box(
      ctx,
      x + 0.06,
      y + 0.06,
      w - 0.12,
      d - 0.12,
      19,
      10,
      'rgba(255,255,255,0.35)',
      'rgba(255,255,255,0.45)',
      'rgba(255,255,255,0.3)',
    );
    for (let i = 0; i < 9; i++)
      oval(
        ctx,
        top[0] - 8 + (i % 5) * 4,
        top[1] - 3 - Math.floor(i / 5) * 3 - (i % 2),
        2,
        2,
        palette.cream,
      );
    box(ctx, x, y, w, d, 29, 2, palette.red, palette.red, palette.redShade);
  } else if (kind === 1) {
    for (let i = 0; i < 3; i++) {
      const sx = top[0] - 7 + i * 7;
      const bob = Math.sin(t * 2 + i) * 0.5;
      stroke(
        ctx,
        [
          [sx, top[1]],
          [sx, top[1] - 9],
        ],
        palette.cream,
        1,
      );
      oval(ctx, sx, top[1] - 13 + bob, 4.5, 4.5, palette.pink);
      oval(ctx, sx - 1.5, top[1] - 14.5 + bob, 1.8, 1.8, palette.cream);
    }
  } else if (kind === 2) {
    stroke(ctx, [top, [top[0], top[1] - 22]], palette.metalShade, 1.2);
    dome(ctx, [top[0], top[1] - 18], 0.75, 0, 9, BLUE, 0, 10);
    for (let i = 0; i < 3; i++)
      oval(
        ctx,
        top[0] - 6 + i * 6,
        top[1] - 2,
        2.5,
        2.5,
        [palette.pink, palette.cream, palette.woodLight][i],
      );
  } else {
    // A giant drink on the roof.
    const [cx, cy] = top;
    poly(
      ctx,
      [
        [cx - 5, cy],
        [cx + 5, cy],
        [cx + 7, cy - 16],
        [cx - 7, cy - 16],
      ],
      palette.red,
    );
    poly(
      ctx,
      [
        [cx - 5.5, cy - 6],
        [cx + 5.5, cy - 6],
        [cx + 6, cy - 10],
        [cx - 6, cy - 10],
      ],
      palette.cream,
    );
    oval(ctx, cx, cy - 16, 7, 2, palette.cream);
    stroke(
      ctx,
      [
        [cx + 1, cy - 16],
        [cx + 4, cy - 24],
      ],
      palette.cream,
      1.5,
    );
  }
}

function ticketBooth(ctx: Ctx, prop: Prop) {
  const x = prop.x + 0.15;
  const y = prop.y + 0.15;
  poly(ctx, rectPoints({ x: x + 0.2, y: y + 0.2, w: 0.7, h: 0.7 }), palette.shadow);
  box(ctx, x, y, 0.7, 0.7, 0, 26, palette.cream, palette.red, palette.redShade);
  // The window and its awning are on the high-y side, hidden from behind.
  if (faces(0, 1)) ticketWindow(ctx, x, y);
  box(ctx, x - 0.05, y - 0.05, 0.8, 0.8, 26, 3, palette.blue, palette.blueShade, palette.blueShade);
  onPlane(ctx, at(x + 0.35, y + 0.35, 38), () =>
    signBoard(ctx, 'TICKETS', 28, 9, { board: palette.gold, edge: palette.red, text: palette.red }),
  );
}

function ticketWindow(ctx: Ctx, x: number, y: number) {
  poly(
    ctx,
    [
      at(x + 0.15, y + 0.7, 10),
      at(x + 0.55, y + 0.7, 10),
      at(x + 0.55, y + 0.7, 20),
      at(x + 0.15, y + 0.7, 20),
    ],
    palette.opening,
  );
  for (let i = 0; i < 6; i++) {
    const xa = lerp(x - 0.05, x + 0.75, i / 6);
    const xb = lerp(x - 0.05, x + 0.75, (i + 1) / 6);
    poly(
      ctx,
      [at(xa, y + 0.7, 23), at(xb, y + 0.7, 23), at(xb, y + 0.95, 17), at(xa, y + 0.95, 17)],
      i % 2 ? palette.cream : palette.blue,
    );
  }
}

function bench(ctx: Ctx, prop: Prop) {
  const x = prop.x + 0.12;
  const y = prop.y + 0.4;
  for (const lx of [x + 0.08, x + 0.68])
    box(ctx, lx, y + 0.05, 0.05, 0.2, 0, 6, palette.woodDark, palette.woodDark, palette.woodDark);
  box(ctx, x, y, 0.76, 0.26, 6, 2, palette.woodLight, palette.wood, palette.woodDark);
  box(ctx, x, y - 0.02, 0.76, 0.06, 8, 7, palette.woodLight, palette.wood, palette.woodDark);
}

function planter(ctx: Ctx, prop: Prop) {
  const c = at(prop.x + 0.5, prop.y + 0.5);
  groundOval(ctx, c, 3, 1, 10, 4, palette.shadow);
  box(
    ctx,
    prop.x + 0.28,
    prop.y + 0.28,
    0.44,
    0.44,
    0,
    8,
    palette.creamShade,
    palette.cream,
    palette.creamShade,
  );
  oval(ctx, c[0] - 3, c[1] - 13, 5, 5, palette.hedge);
  oval(ctx, c[0] + 3, c[1] - 13, 5, 5, palette.hedgeDark);
  oval(ctx, c[0], c[1] - 17, 5, 5, palette.hedgeLight);
}

function balloons(ctx: Ctx, prop: Prop, t: number) {
  const c = at(prop.x + 0.5, prop.y + 0.5);
  groundOval(ctx, c, 2, 1, 5, 2, palette.shadow);
  box(
    ctx,
    prop.x + 0.42,
    prop.y + 0.42,
    0.16,
    0.16,
    0,
    4,
    palette.blue,
    palette.blueShade,
    palette.blueShade,
  );
  for (let i = 0; i < 3; i++) {
    const bob = Math.sin(t * 1.8 + i + prop.x) * 1.5;
    const bx = c[0] - 6 + i * 6;
    const by = c[1] - 40 - (i === 1 ? 7 : 0) + bob;
    const color = palette.balloons[(i + prop.x) % palette.balloons.length];
    ctx.strokeStyle = palette.metalShade;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(c[0], c[1] - 4);
    ctx.quadraticCurveTo(bx, by + 18, bx, by + 7);
    ctx.stroke();
    oval(ctx, bx, by, 5, 6.5, color);
    oval(ctx, bx - 1.8, by - 2.5, 1.4, 2, 'rgba(255,255,255,0.6)');
    poly(
      ctx,
      [
        [bx - 1, by + 7],
        [bx + 1, by + 7],
        [bx, by + 6],
      ],
      color,
    );
  }
}

/** How high a billboard's sign stands, to the bottom of its board. */
const BILLBOARD_HEIGHT = 40;

/**
 * The billboard's sign, in plane-local pixels: the banner plus its purple frame.
 * The board keeps the banner image's shape, 4 by 1.
 */
const BILLBOARD_SIGN = { width: 144, height: 36, frame: 3 };

let banner: HTMLImageElement | undefined;

/** The AI DevCon banner, loaded the first time the billboard is drawn. */
function bannerImage(): HTMLImageElement {
  if (!banner) {
    banner = new Image();
    banner.src = bannerUrl;
  }
  return banner;
}

/** Where a billboard's posts stand, and the point its sign is centred on. */
function billboardFrame(prop: Prop) {
  const y = prop.y + 0.5;
  const left = prop.x + 0.35;
  const right = prop.x + prop.w - 0.35;
  return { y, left, right, centre: at((left + right) / 2, y, BILLBOARD_HEIGHT + 18) };
}

/**
 * The screen box a billboard covers, sign and posts, for clicks and fading.
 * The sign sits on a slanted plane (see onPlane), so its corners are mapped
 * along the same axis.
 */
function billboardBounds(prop: Prop): Box {
  const { y, left, right, centre } = billboardFrame(prop);
  const halfWidth = BILLBOARD_SIGN.width / 2 + BILLBOARD_SIGN.frame;
  const halfHeight = BILLBOARD_SIGN.height / 2 + BILLBOARD_SIGN.frame;
  const axis = planeAxis(lean, true);
  const feet = [at(left, y), at(right, y)];
  return {
    left: Math.min(centre[0] - axis.x * halfWidth, ...feet.map((p) => p[0])),
    right: Math.max(centre[0] + axis.x * halfWidth, ...feet.map((p) => p[0])),
    top: centre[1] - Math.abs(axis.y) * halfWidth - halfHeight,
    bottom: Math.max(
      centre[1] + Math.abs(axis.y) * halfWidth + halfHeight,
      ...feet.map((p) => p[1]),
    ),
  };
}

/** The AI DevCon billboard: the event banner, lit, on two posts. Clicking it opens the event page. */
function billboard(ctx: Ctx, prop: Prop, t: number) {
  const { y, left, right, centre } = billboardFrame(prop);
  poly(
    ctx,
    rectPoints({ x: prop.x + 0.3, y: prop.y + 0.4, w: prop.w - 0.4, h: 0.5 }),
    palette.shadow,
  );
  for (const px of [left, right]) {
    box(
      ctx,
      px - 0.07,
      y - 0.07,
      0.14,
      0.14,
      0,
      BILLBOARD_HEIGHT + 12,
      palette.woodLight,
      palette.wood,
      palette.woodDark,
    );
  }
  onPlane(ctx, centre, () => {
    const { width, height, frame } = BILLBOARD_SIGN;
    ctx.fillStyle = palette.purple;
    ctx.beginPath();
    ctx.roundRect(
      -width / 2 - frame,
      -height / 2 - frame,
      width + frame * 2,
      height + frame * 2,
      5,
    );
    ctx.fill();
    ctx.fillStyle = palette.ink;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, 3);
    ctx.fill();
    // Until the banner loads, the board stays plain.
    const image = bannerImage();
    if (image.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = Math.sin(t * 4 - i * 0.7) > 0 ? palette.cream : palette.goldShade;
      ctx.beginPath();
      ctx.arc(-width / 2 + 4 + i * ((width - 8) / 11), -height / 2 - 1.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** How high the top of a bunting pole is. */
const POLE_HEIGHT = 44;

function buntingPole(ctx: Ctx, prop: Prop) {
  const [x, y] = at(prop.x + 0.5, prop.y + 0.5);
  groundOval(ctx, [x, y], 2, 1, 4, 1.6, palette.shadow);
  poly(
    ctx,
    [
      [x - 1.3, y],
      [x + 1.3, y],
      [x + 1.3, y - POLE_HEIGHT],
      [x - 1.3, y - POLE_HEIGHT],
    ],
    palette.cream,
  );
  for (let z = 4; z < POLE_HEIGHT; z += 8)
    poly(
      ctx,
      [
        [x - 1.3, y - z],
        [x + 1.3, y - z - 2],
        [x + 1.3, y - z - 5],
        [x - 1.3, y - z - 3],
      ],
      palette.red,
    );
  knob(ctx, x, y - POLE_HEIGHT - 1);
}

/**
 * Bunting between the poles, skipping any strung outside the view. `place`
 * says where a tile position `z` pixels up is drawn, for when the midway is
 * turned; it defaults to the usual view.
 */
export function drawBunting(
  ctx: Ctx,
  map: MidwayMap,
  t: number,
  view: Box,
  place: (x: number, y: number, z: number) => Pt = at,
) {
  map.bunting.forEach(([a, b], n) => {
    const p = place(a.x + 0.5, a.y + 0.5, POLE_HEIGHT - 2);
    const q = place(b.x + 0.5, b.y + 0.5, POLE_HEIGHT - 2);
    if (Math.max(p[0], q[0]) < view.left || Math.min(p[0], q[0]) > view.right) return;
    if (Math.max(p[1], q[1]) + 20 < view.top || Math.min(p[1], q[1]) > view.bottom) return;
    const sag = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.12;
    const points: Pt[] = [];
    const count = 12;
    for (let i = 0; i <= count; i++) {
      const s = i / count;
      points.push([lerp(p[0], q[0], s), lerp(p[1], q[1], s) + 4 * sag * s * (1 - s)]);
    }
    stroke(ctx, points, palette.woodDark, 0.6);
    flags(ctx, points, t, 4, n);
  });
}

function ferrisWheel(ctx: Ctx, prop: Prop, t: number) {
  const cx = prop.x + prop.w / 2;
  const cy = prop.y + prop.h / 2;
  const radius = 60;
  const hubZ = 76;
  const spread = 0.28;
  const turn = t * 0.2;
  const cars = 10;
  const hubAt = (offset: number) => at(cx, cy + offset, hubZ);
  // The wheel turns in a plane along the x axis, which turns with the ground.
  const axis = planeAxis(lean);
  const onWheel = (offset: number, angle: number, r = radius): Pt => {
    const [hx, hy] = hubAt(offset);
    return [
      hx + Math.cos(angle) * r * axis.x,
      hy + Math.cos(angle) * r * axis.y - Math.sin(angle) * r,
    ];
  };
  // The rim on the high-y side is the near one, unless we're round the back.
  const near = faces(0, 1) ? spread : -spread;
  const ring = (offset: number, r: number, color: string, width: number) => {
    const points: Pt[] = [];
    for (let i = 0; i <= 48; i++) points.push(onWheel(offset, (i / 48) * Math.PI * 2, r));
    stroke(ctx, points, color, width);
  };
  const legs = (offset: number, color: string) => {
    stroke(ctx, [at(cx - 1.4, cy + offset), hubAt(offset), at(cx + 1.4, cy + offset)], color, 4.5);
  };

  const base = at(cx, cy);
  groundOval(ctx, base, 10, 4, 44, 14, palette.shadow);
  legs(-near - Math.sign(near) * 0.15, palette.creamShade);
  for (const side of [-near, near]) {
    if (side === near) {
      // The cars hang between the two rims.
      for (let i = 0; i < cars; i++) {
        const angle = turn + (i / cars) * Math.PI * 2;
        const [gx, gy] = onWheel(0, angle);
        stroke(
          ctx,
          [
            [gx, gy],
            [gx, gy + 4],
          ],
          palette.metalShade,
          1,
        );
        ctx.fillStyle = palette.red;
        ctx.beginPath();
        ctx.roundRect(gx - 5, gy + 4, 10, 8, 2);
        ctx.fill();
        poly(
          ctx,
          [
            [gx - 6, gy + 4],
            [gx + 6, gy + 4],
            [gx + 4, gy + 1.5],
            [gx - 4, gy + 1.5],
          ],
          palette.gold,
        );
        poly(
          ctx,
          [
            [gx - 3.5, gy + 6],
            [gx + 3.5, gy + 6],
            [gx + 3.5, gy + 8.5],
            [gx - 3.5, gy + 8.5],
          ],
          palette.cream,
        );
      }
    }
    for (let i = 0; i < cars; i++) {
      const angle = turn + (i / cars) * Math.PI * 2;
      stroke(ctx, [hubAt(side), onWheel(side, angle)], palette.cream, 1.4);
    }
    ring(side, radius * 0.6, palette.gold, 4);
    ring(side, radius, side === near ? palette.blue : palette.blueShade, 4.5);
  }
  stroke(ctx, [hubAt(-near), hubAt(near)], palette.woodDark, 4);
  const hub = hubAt(near);
  oval(ctx, hub[0], hub[1], 7, 7, palette.wood);
  oval(ctx, hub[0], hub[1], 3.5, 3.5, palette.woodDark);
  legs(near + Math.sign(near) * 0.15, palette.cream);
  box(ctx, cx - 0.6, cy - 0.5, 1.2, 1, 0, 4, palette.creamShade, palette.cream, palette.creamShade);
}

// ── Booths ────────────────────────────────────────────────────────────────

const BOOTH_SCHEMES = [
  {
    wall: palette.gold,
    wallShade: palette.goldShade,
    awning: [palette.blue, palette.cream],
    awningShade: [palette.blueShade, palette.creamShade],
  },
  {
    wall: palette.cream,
    wallShade: palette.creamShade,
    awning: [palette.red, palette.cream],
    awningShade: [palette.redShade, palette.creamShade],
  },
  {
    wall: palette.sky2,
    wallShade: palette.blue,
    awning: [palette.gold, palette.cream],
    awningShade: [palette.goldShade, palette.creamShade],
  },
  {
    wall: palette.pink,
    wallShade: palette.pinkShade,
    awning: [palette.red, palette.gold],
    awningShade: [palette.redShade, palette.goldShade],
  },
] as const;
const CLOSED_SCHEME = {
  wall: palette.closed,
  wallShade: palette.closedShade,
  awning: [palette.closed, palette.metal],
  awningShade: [palette.closedShade, palette.metalShade],
} as const;

const BOOTH_WALL = 34;
/** How far above a booth's footprint its sign hangs. */
export const BOOTH_SIGN_HEIGHT = BOOTH_WALL + 22;

function target(ctx: Ctx, r: number) {
  const rings = [palette.red, palette.cream, palette.red, palette.cream];
  rings.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1 - i / rings.length), 0, Math.PI * 2);
    ctx.fill();
  });
}

function booth(ctx: Ctx, slot: BoothSlot, name: string, t: number, glow: boolean) {
  const open = slot.gameId !== undefined;
  const scheme = open ? BOOTH_SCHEMES[slot.index % BOOTH_SCHEMES.length] : CLOSED_SCHEME;
  const x0 = slot.x + 0.15;
  const y0 = slot.y + 0.15;
  const s = 1.7;
  const x1 = x0 + s;
  const y1 = y0 + s;
  const wall = BOOTH_WALL;

  poly(ctx, rectPoints({ x: x0 + 0.35, y: y0 + 0.35, w: s, h: s }), palette.shadow);
  // Striped awnings over each window. One round the back is drawn before the
  // walls, so it only shows where it reaches out past them.
  const reach = open ? 0.42 : 0.12;
  const strips = 8;
  const awningX = () => {
    for (let i = 0; i < strips; i++) {
      const ya = lerp(y1 + 0.06, y0 - 0.06, i / strips);
      const yb = lerp(y1 + 0.06, y0 - 0.06, (i + 1) / strips);
      poly(
        ctx,
        [
          at(x1 + 0.06, ya, wall),
          at(x1 + 0.06, yb, wall),
          at(x1 + 0.06 + reach, yb, wall - 8),
          at(x1 + 0.06 + reach, ya, wall - 8),
        ],
        scheme.awningShade[i % 2],
      );
    }
    scallops(
      ctx,
      { x: x1 + 0.06 + reach, y: y1 + 0.06 },
      { x: x1 + 0.06 + reach, y: y0 - 0.06 },
      wall - 8,
      strips,
      2.5,
      scheme.awningShade,
    );
  };
  const awningY = () => {
    for (let i = 0; i < strips; i++) {
      const xa = lerp(x0 - 0.06, x1 + 0.06, i / strips);
      const xb = lerp(x0 - 0.06, x1 + 0.06, (i + 1) / strips);
      poly(
        ctx,
        [
          at(xa, y1 + 0.06, wall),
          at(xb, y1 + 0.06, wall),
          at(xb, y1 + 0.06 + reach, wall - 8),
          at(xa, y1 + 0.06 + reach, wall - 8),
        ],
        scheme.awning[i % 2],
      );
    }
    scallops(
      ctx,
      { x: x0 - 0.06, y: y1 + 0.06 + reach },
      { x: x1 + 0.06, y: y1 + 0.06 + reach },
      wall - 8,
      strips,
      2.5,
      scheme.awning,
    );
  };
  const frontX = faces(1, 0);
  const frontY = faces(0, 1);
  if (!frontX) awningX();
  if (!frontY) awningY();
  box(ctx, x0, y0, s, s, 0, wall, scheme.wall, scheme.wall, scheme.wallShade);

  // A window and counter on its two front faces, when we can see them.
  const windows = [
    { a: { x: x0 + 0.15, y: y1 }, b: { x: x1 - 0.15, y: y1 }, out: { x: 0, y: 1 } },
    { a: { x: x1, y: y1 - 0.15 }, b: { x: x1, y: y0 + 0.15 }, out: { x: 1, y: 0 } },
  ];
  windows.forEach(({ a, b, out }, side) => {
    if (!faces(out.x, out.y)) return;
    poly(
      ctx,
      [at(a.x, a.y, 9), at(b.x, b.y, 9), at(b.x, b.y, wall - 7), at(a.x, a.y, wall - 7)],
      palette.opening,
    );
    if (open) {
      for (let i = 0; i < 4; i++) {
        const p = at(lerp(a.x, b.x, (i + 0.5) / 4), lerp(a.y, b.y, (i + 0.5) / 4), 13);
        const hop = Math.sin(t * 2 + i + slot.index + side) > 0.9 ? 1.5 : 0;
        const color = palette.balloons[(i + side + slot.index) % palette.balloons.length];
        oval(ctx, p[0], p[1] - hop, 2.6, 2.6, color);
        oval(ctx, p[0] - 1.6, p[1] - 2.4 - hop, 1, 1, color);
        oval(ctx, p[0] + 1.6, p[1] - 2.4 - hop, 1, 1, color);
      }
    } else {
      // Shutters down.
      for (let i = 0; i < 4; i++) {
        const z = 9 + i * 3;
        poly(
          ctx,
          [at(a.x, a.y, z), at(b.x, b.y, z), at(b.x, b.y, z + 2.2), at(a.x, a.y, z + 2.2)],
          palette.metalShade,
        );
      }
    }
    const lip = 0.14;
    const aOut = { x: a.x + out.x * lip, y: a.y + out.y * lip };
    const bOut = { x: b.x + out.x * lip, y: b.y + out.y * lip };
    poly(
      ctx,
      [at(a.x, a.y, 9), at(b.x, b.y, 9), at(bOut.x, bOut.y, 9), at(aOut.x, aOut.y, 9)],
      palette.woodLight,
    );
    poly(
      ctx,
      [at(aOut.x, aOut.y, 9), at(bOut.x, bOut.y, 9), at(bOut.x, bOut.y, 7), at(aOut.x, aOut.y, 7)],
      palette.woodDark,
    );
  });

  box(
    ctx,
    x0 - 0.06,
    y0 - 0.06,
    s + 0.12,
    s + 0.12,
    wall,
    3,
    scheme.wall,
    scheme.wallShade,
    scheme.wallShade,
  );

  if (frontX) awningX();
  if (frontY) awningY();

  // The sign on the roof, with the game's name on it.
  const signAt = at(x0 + s / 2, y0 + s / 2, BOOTH_SIGN_HEIGHT - 6);
  onPlane(ctx, signAt, () => {
    ctx.fillStyle = palette.woodDark;
    ctx.fillRect(-20, 2, 2, 12);
    ctx.fillRect(18, 2, 2, 12);
    if (open) {
      ctx.save();
      ctx.translate(0, -18);
      target(ctx, 9);
      ctx.restore();
    }
    signBoard(
      ctx,
      name,
      60,
      16,
      open
        ? { board: palette.cream, edge: palette.red, text: palette.red }
        : { board: palette.metal, edge: palette.closedShade, text: palette.closedShade },
      glow,
    );
    if (open) {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = Math.sin(t * 5 + i * 1.3) > -0.2 ? palette.gold : palette.goldShade;
        ctx.beginPath();
        ctx.arc(-28 + i * (56 / 7), -10, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

// ── Bounds, for clicks and for fading things in front of the player ───────

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The box a footprint of tiles, and everything up to `height` above it, is
 * drawn in, `pad` wider all round. It turns with the ground inside `standing`.
 */
function footprintBounds(x: number, y: number, w: number, h: number, height: number, pad = 0): Box {
  const corners = [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)];
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  return {
    left: Math.min(...xs) - pad,
    right: Math.max(...xs) + pad,
    top: Math.min(...ys) - height - pad,
    bottom: Math.max(...ys) + pad,
  };
}

/** The screen box a booth and its sign are drawn in. */
export function boothBounds(slot: BoothSlot): Box {
  return footprintBounds(slot.x, slot.y, 2, 2, BOOTH_SIGN_HEIGHT + 14, 2);
}

const PROP_HEIGHTS: Record<Prop['kind'], number> = {
  'big-top': 100,
  'round-tent': 80,
  'peaked-tent': 56,
  'ferris-wheel': 150,
  carousel: 86,
  wagon: 38,
  cart: 50,
  'ticket-booth': 46,
  bench: 16,
  planter: 22,
  balloons: 52,
  'bunting-pole': 0,
  billboard: BILLBOARD_HEIGHT + 40,
};

/** Roughly the screen box a prop is drawn in. */
export function propBounds(prop: Prop): Box {
  if (prop.kind === 'billboard') return billboardBounds(prop);
  return footprintBounds(prop.x, prop.y, prop.w, prop.h, PROP_HEIGHTS[prop.kind]);
}

// ── People ────────────────────────────────────────────────────────────────

export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  cap?: string;
  /** Long sleeves in this colour; bare arms without. */
  sleeves?: string;
  /** A coat over the shirt, down to the knees. */
  jacket?: string;
  /** Bare legs below the knee. */
  shorts?: boolean;
  beanie?: string;
  /** A raincoat's hood, in the jacket's colour. */
  hood?: boolean;
  /** An umbrella held up overhead. */
  umbrella?: string;
}

export function visitorLook(n: number): Look {
  return {
    skin: palette.skins[n % palette.skins.length],
    hair: palette.hairs[(n * 3 + 1) % palette.hairs.length],
    shirt: palette.shirts[(n * 2 + 1) % palette.shirts.length],
    pants: palette.pants[n % palette.pants.length],
  };
}

export const PLAYER_LOOK: Look = {
  skin: palette.skins[0],
  hair: palette.hairs[2],
  shirt: palette.red,
  pants: palette.pants[0],
  cap: palette.gold,
};

export function drawWalker(ctx: Ctx, walker: Walker, look: Look, player = false, t = 0) {
  const p = toScreen(walker.x, walker.y);
  const swing = walker.walking ? Math.sin(walker.stride * Math.PI * 2.2) : 0;
  person(ctx, p.x, p.y, look, {
    swing,
    back: walker.facing === 'back',
    dir: walker.flipped ? -1 : 1,
    player,
    t,
  });
}

// ── The gate ──────────────────────────────────────────────────────────────

const ARCH_HEIGHT = 58;
const ARCH_LEFT = -0.45;
const ARCH_RIGHT = 2.2;

export function archBounds(map: MidwayMap): Box {
  const left = map.avenueX + ARCH_LEFT - 0.6;
  const right = map.avenueX + ARCH_RIGHT + 0.8;
  return footprintBounds(left, map.height - 1.3, right - left, 0.6, ARCH_HEIGHT + 26);
}

/** The spot on the ground under the middle of the gate. */
export function archFoot(map: MidwayMap): Point {
  return toScreen(map.avenueX + (ARCH_LEFT + ARCH_RIGHT + 0.26) / 2, map.height - 0.75);
}

export function drawArch(ctx: Ctx, map: MidwayMap, t: number) {
  const y = map.height - 0.75;
  const left = map.avenueX + ARCH_LEFT;
  const right = map.avenueX + ARCH_RIGHT;
  for (const px of [left, right])
    box(
      ctx,
      px,
      y - 0.15,
      0.26,
      0.26,
      0,
      ARCH_HEIGHT,
      palette.woodLight,
      palette.wood,
      palette.woodDark,
    );
  const centre = at((left + right + 0.26) / 2, y, ARCH_HEIGHT + 2);
  onPlane(ctx, centre, () => {
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.ellipse(0, -10, 18, 14, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.red;
    ctx.beginPath();
    ctx.ellipse(0, -10, 12, 9, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    signBoard(ctx, 'TESSL CARNIVAL', 92, 20, {
      board: palette.wood,
      edge: palette.woodDark,
      text: palette.gold,
    });
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = Math.sin(t * 5 - i * 0.8) > 0 ? palette.cream : palette.goldShade;
      ctx.beginPath();
      ctx.arc(-44 + i * (88 / 13), 13.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  for (const px of [left, right]) {
    const top = at(px + 0.13, y - 0.02, ARCH_HEIGHT);
    flag(ctx, top[0], top[1], t + px, palette.red);
  }
}

// ── The sky ───────────────────────────────────────────────────────────────

export interface Cloud {
  x: number;
  y: number;
  size: number;
  speed: number;
}

export function drawCloud(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  colors: { cloud: string; cloudShade: string } = palette,
) {
  ctx.fillStyle = colors.cloud;
  ctx.beginPath();
  ctx.roundRect(x - 30 * size, y - 8 * size, 60 * size, 12 * size, 6 * size);
  ctx.arc(x - 14 * size, y - 8 * size, 11 * size, 0, Math.PI * 2);
  ctx.arc(x + 4 * size, y - 13 * size, 15 * size, 0, Math.PI * 2);
  ctx.arc(x + 20 * size, y - 6 * size, 9 * size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.cloudShade;
  ctx.beginPath();
  ctx.roundRect(x - 30 * size, y, 60 * size, 4 * size, 2 * size);
  ctx.fill();
}

export interface Floater {
  /** The spot on the ground it was let go over, in world pixels. */
  x: number;
  y: number;
  /** How far above that spot it has floated. */
  rise: number;
  age: number;
  color: string;
}

/** Balloons someone let go of, drifting up into the sky. */
export function drawFloaters(ctx: Ctx, floaters: readonly Floater[]) {
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, 6 - f.age));
    const sway = Math.sin(f.age * 2) * 3;
    const y = f.y - f.rise;
    ctx.strokeStyle = palette.metalShade;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(f.x + sway, y + 7);
    ctx.quadraticCurveTo(f.x + sway - 3, y + 13, f.x + sway, y + 18);
    ctx.stroke();
    oval(ctx, f.x + sway, y, 5, 6.5, f.color);
    oval(ctx, f.x + sway - 1.8, y - 2.5, 1.4, 2, 'rgba(255,255,255,0.6)');
  }
  ctx.globalAlpha = 1;
}

/**
 * Rain, snow and the season's leaves, blossom or seeds, drawn over the whole
 * view in CSS pixels, and a mist when the weather has one. Kept faint on purpose.
 */
export function drawWeather(
  ctx: Ctx,
  particles: readonly Particle[],
  look: WeatherLook,
  width: number,
  height: number,
) {
  if (look.fog > 0) {
    ctx.globalAlpha = look.fog * 0.4;
    ctx.fillStyle = weatherColors.fog;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  const slant = look.wind * 0.35;
  ctx.lineCap = 'round';
  for (const p of particles) {
    const x = p.x * width;
    const y = p.y * height;
    const pick = (colors: readonly string[]) => colors[Math.floor(p.size * colors.length)];
    switch (p.kind) {
      case 'rain': {
        const length = 8 + p.size * 8;
        ctx.strokeStyle = weatherColors.rain;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - slant * length, y - length);
        ctx.stroke();
        break;
      }
      case 'snow':
        oval(ctx, x, y, 1 + p.size * 1.5, 1 + p.size * 1.5, weatherColors.snow);
        break;
      case 'leaf':
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.translate(x, y);
        ctx.rotate(p.phase);
        oval(ctx, 0, 0, 4 + p.size * 2, 2 + p.size, pick(weatherColors.leaves));
        ctx.restore();
        break;
      case 'petal':
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.translate(x, y);
        ctx.rotate(p.phase);
        oval(ctx, 0, 0, 2.5 + p.size, 1.5 + p.size * 0.5, pick(weatherColors.petals));
        ctx.restore();
        break;
      case 'seed':
        oval(ctx, x, y, 1.2, 1.2, weatherColors.seed);
        break;
    }
  }
}

// ── Floodlights ───────────────────────────────────────────────────────────

/** How high a floodlight's lamps sit. */
const FLOODLIGHT_HEIGHT = 84;
/** How far the lamp bank reaches either side of its mast, in tiles. */
const BANK_HALF = 0.45;
/** Where along the bank its four lamps sit, as a share of BANK_HALF. */
const LAMPS = [-0.75, -0.25, 0.25, 0.75];
/** How far one tile along the ground runs, in pixels, seen square on. */
const TILE_SPAN = TILE_W / Math.SQRT2;

/** The tile direction along a lamp bank that faces `facing`. */
function bankAxis(facing: Point): Point {
  return { x: -facing.y, y: facing.x };
}

/** A floodlight's bounds, for depth sorting and skipping it off screen. */
export function floodlightBounds(spot: Point): Box {
  const [x, y] = at(spot.x, spot.y);
  return { left: x - 12, right: x + 12, top: y - FLOODLIGHT_HEIGHT - 14, bottom: y + 3 * flat };
}

/**
 * A lattice mast with a bank of four lamps on top, lit by `brightness`. The
 * bank faces `facing` (see floodlightFacing) and turns with the ground: seen
 * from in front it shows its lamps, and from behind its back.
 */
export function drawFloodlight(ctx: Ctx, spot: Point, facing: Point, brightness: number) {
  const [x, y] = at(spot.x, spot.y);
  groundOval(ctx, [x, y], 3, 1, 6, 2.4, palette.shadow);
  const top = y - FLOODLIGHT_HEIGHT;
  poly(
    ctx,
    [
      [x - 3, y],
      [x + 3, y],
      [x + 1.2, top],
      [x - 1.2, top],
    ],
    floodlightColors.mastShade,
  );
  ctx.strokeStyle = floodlightColors.mast;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let z = 0; z < FLOODLIGHT_HEIGHT - 6; z += 10) {
    const s = (w: number) => 3 - (1.8 * w) / FLOODLIGHT_HEIGHT;
    ctx.moveTo(x - s(z), y - z);
    ctx.lineTo(x + s(z + 10), y - z - 10);
  }
  ctx.stroke();

  // The lamp bank: a frame with four lamps. Their glare comes with the light.
  const axis = bankAxis(facing);
  const along = (share: number, z: number) =>
    at(spot.x + axis.x * share * BANK_HALF, spot.y + axis.y * share * BANK_HALF, z);
  const lit = faces(facing.x, facing.y);
  poly(
    ctx,
    [
      along(-1, FLOODLIGHT_HEIGHT + 1),
      along(1, FLOODLIGHT_HEIGHT + 1),
      along(1, FLOODLIGHT_HEIGHT + 11),
      along(-1, FLOODLIGHT_HEIGHT + 11),
    ],
    lit ? floodlightColors.mast : floodlightColors.mastShade,
  );
  if (!lit) return;
  // Each lamp is round, so it narrows as the bank turns side-on.
  const [ax] = along(1, 0);
  const [bx] = along(-1, 0);
  const rx = Math.max(0.5, Math.min(2, (2 * Math.abs(ax - bx)) / (2 * BANK_HALF * TILE_SPAN)));
  for (const share of LAMPS) {
    const [lx, ly] = along(share, FLOODLIGHT_HEIGHT + 6);
    oval(ctx, lx, ly, rx, 3, brightness > 0 ? floodlightColors.lamp : floodlightColors.lampOff);
  }
}

/**
 * Where a mast's lamps are, in view pixels, for a midway seen from `view`
 * through the ground's transform `ground` from viewMatrix: on top of the
 * mast, which stands upright wherever its foot lands, and whether they face
 * the viewer. `lamps` runs along the bank, which faces `facing`.
 */
export function floodlightLamps(
  view: View,
  ground: Matrix,
  spot: Point,
  facing: Point,
): { center: Point; lamps: Point[]; facesViewer: boolean } {
  const foot = toScreen(spot.x, spot.y);
  const lean = leanMatrix(view, ground, foot);
  const stand = standMatrix(view, ground, foot);
  const axis = bankAxis(facing);
  const point = (share: number): Point => {
    const s = toScreen(spot.x + axis.x * share * BANK_HALF, spot.y + axis.y * share * BANK_HALF);
    const p = applyMatrix(lean, s);
    return applyMatrix(stand, { x: p.x, y: p.y - FLOODLIGHT_HEIGHT - 6 });
  };
  return {
    center: point(0),
    lamps: LAMPS.map(point),
    facesViewer: facesViewer(lean, facing.x, facing.y),
  };
}

/** A soft round glow, `stops` from the middle out, added onto what's there. */
function glow(ctx: Ctx, x: number, y: number, radius: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/**
 * The floodlights' light, drawn over the time of day's wash, in view pixels:
 * the caller sets the canvas to them. `ground` is the ground's transform from
 * viewMatrix, for a midway seen from `view`. Each mast's lamps throw a beam
 * in toward the middle, faint in clear air and plainer in `haze` (0 to 1:
 * fog, rain or snow), that lays a pool of light on the ground, bright under
 * the beam and fading out past it as real light does (see `groundLight`).
 * Nothing else lights the midway, so there's no edge but the beams'. The
 * lamps burn white with a glare where they face the viewer; from behind,
 * only the bloom round the bank shows.
 */
export function drawFloodlightGlow(
  ctx: Ctx,
  map: MidwayMap,
  spots: readonly Point[],
  brightness: number,
  view: View,
  ground: Matrix,
  haze = 0,
) {
  if (brightness <= 0) return;
  const lamps = spots.map((spot) => {
    const bank = floodlightLamps(view, ground, spot, floodlightFacing(spot, map));
    const aim = floodlightAim(spot, map);
    const pool = toScreen(aim.point.x, aim.point.y);
    const reach = Math.hypot(aim.point.x - spot.x, aim.point.y - spot.y);
    const stops = groundLightStops(reach, aim.radius);
    return { bank, pool, rx: aim.radius * ISO_RX, ry: aim.radius * ISO_RY, stops };
  });

  // The pools on the ground: round in the world, so squashed on screen, and
  // turned and tilted with it. Each fades out the way the lamps' light does,
  // so the beams alone set how far the light reaches and what shape it lands
  // in, hedge or no hedge.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.transform(ground.a, ground.b, ground.c, ground.d, ground.e, ground.f);
  for (const { pool, rx, ry, stops } of lamps) {
    ctx.save();
    ctx.translate(pool.x, pool.y);
    ctx.scale(1, ry / rx);
    ctx.globalAlpha = 0.3 * brightness;
    glow(
      ctx,
      0,
      0,
      rx,
      stops.map(([at, strength]) => [at, floodlightLightAt(strength)]),
    );
    ctx.restore();
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { bank, pool, rx, ry } of lamps) {
    // The beam: from the lamp bank out to the pool's edges, fading as it goes.
    const { x, y } = bank.center;
    const { x: px, y: py } = applyMatrix(ground, pool);
    const dx = px - x;
    const dy = py - y;
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      const nx = -dy / length;
      const ny = dx / length;
      // How far the pool, turned and tilted with the ground, reaches across the beam.
      const spread =
        Math.hypot(rx * (ground.a * nx + ground.b * ny), ry * (ground.c * nx + ground.d * ny)) *
        0.8;
      const beam = ctx.createLinearGradient(x, y, px, py);
      beam.addColorStop(0, floodlightColors.light);
      beam.addColorStop(1, floodlightColors.fade);
      ctx.globalAlpha = (0.1 + 0.3 * haze) * brightness;
      poly(
        ctx,
        [
          [x + nx * 9, y + ny * 9],
          [px + nx * spread, py + ny * spread],
          [px - nx * spread, py - ny * spread],
          [x - nx * 9, y - ny * 9],
        ],
        beam,
      );
    }

    // The glare: a wide bloom, and where the lamps face the viewer, a flare
    // across the bank and a white-hot core on each lamp.
    const facing = bank.facesViewer;
    ctx.globalAlpha = (0.35 + 0.35 * haze) * brightness * (facing ? 1 : 0.5);
    glow(ctx, x, y, 44, [
      [0, floodlightColors.light],
      [0.25, floodlightColors.lightSoft],
      [1, floodlightColors.fade],
    ]);
    if (!facing) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.08);
    ctx.globalAlpha = 0.5 * brightness;
    glow(ctx, 0, 0, 34, [
      [0, floodlightColors.glare],
      [1, floodlightColors.glareFade],
    ]);
    ctx.restore();
    ctx.globalAlpha = brightness;
    for (const lamp of bank.lamps) {
      glow(ctx, lamp.x, lamp.y, 5, [
        [0, floodlightColors.glare],
        [0.5, floodlightColors.glare],
        [1, floodlightColors.glareFade],
      ]);
    }
  }
  ctx.restore();
}

// ── Everything else ───────────────────────────────────────────────────────

export function drawProp(ctx: Ctx, prop: Prop, t: number) {
  switch (prop.kind) {
    case 'big-top':
      return bigTop(ctx, prop, t);
    case 'round-tent': {
      const colors = TENT_COLORS[prop.variant % TENT_COLORS.length];
      return roundTent(
        ctx,
        prop.x + prop.w / 2,
        prop.y + prop.h / 2,
        1.55,
        30,
        34,
        colors,
        t,
        prop.variant % 2 ? palette.blue : palette.gold,
      );
    }
    case 'peaked-tent':
      return peakedTent(ctx, prop, t);
    case 'ferris-wheel':
      return ferrisWheel(ctx, prop, t);
    case 'carousel':
      return carousel(ctx, prop, t);
    case 'wagon':
      return wagon(ctx, prop);
    case 'cart':
      return cart(ctx, prop, t);
    case 'ticket-booth':
      return ticketBooth(ctx, prop);
    case 'bench':
      return bench(ctx, prop);
    case 'planter':
      return planter(ctx, prop);
    case 'balloons':
      return balloons(ctx, prop, t);
    case 'bunting-pole':
      return buntingPole(ctx, prop);
    case 'billboard':
      return billboard(ctx, prop, t);
  }
}

export function drawBooth(ctx: Ctx, slot: BoothSlot, name: string, t: number, glow: boolean) {
  booth(ctx, slot, name, t, glow);
}

/** A rounded callout with a line of text, pointing down at a screen point. */
export function label(ctx: Ctx, text: string, x: number, y: number) {
  const { colors, radius } = theme;
  ctx.font = canvasFont('small', 'bold');
  const width = ctx.measureText(text).width + 22;
  const height = theme.font.small + 14;
  ctx.fillStyle = colors.background;
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, Math.min(radius, height / 2));
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 6, y + height / 2);
  ctx.lineTo(x + 6, y + height / 2);
  ctx.lineTo(x, y + height / 2 + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}
