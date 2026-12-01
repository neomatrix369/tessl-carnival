/**
 * The angle the midway is seen from. The map is drawn flat in isometric
 * screen pixels; the view turns the ground all the way round (yaw) and tilts
 * it between a straight-down view and a low side-on view (pitch). It never
 * tilts past side-on, so nobody sees the midway from underneath.
 *
 * Booths, props and people stand up off the ground rather than lie on it:
 * each one is drawn upright where its spot on the turned ground lands (see
 * standMatrix), so its signs read the right way up from every side, and it
 * gets shorter as the view tilts toward straight down. Its footprint still
 * turns with the ground (see leanMatrix), so its walls turn round with it.
 *
 * `pitch` is how tall the ground looks against its width: 0.5 is the usual
 * isometric view, 1 looks straight down and MIN_PITCH is nearly side-on.
 */

import type { Box } from './render';
import { toScreen, type Point } from './world';

export interface View {
  /** Radians the plane is turned, clockwise on screen. */
  yaw: number;
  pitch: number;
}

/** The usual isometric view, and the one games open from. */
export const DEFAULT_VIEW: View = { yaw: 0, pitch: 0.5 };
export const MIN_PITCH = 0.2;
export const MAX_PITCH = 1;
/** How tall things standing on the ground still look, against the usual view, from straight above. */
export const MIN_STAND = 0.35;
/** Radians per second the turn keys turn the plane. */
export const TURN_SPEED = 1.6;
/** Pitch per second the tilt keys tilt it. */
export const TILT_SPEED = 0.6;

/** A 2D affine transform, as in canvas: x' = a x + c y + e, y' = b x + d y + f. */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** An angle in radians, wrapped into -PI to PI. */
function wrap(angle: number): number {
  const turns = Math.round(angle / (Math.PI * 2));
  return angle - turns * Math.PI * 2;
}

/**
 * Turns and tilts a view. It turns all the way round, as often as asked, and
 * tilts between straight down and side-on.
 */
export function turnView(view: View, yaw: number, pitch: number): View {
  return {
    yaw: wrap(view.yaw + yaw),
    pitch: clamp(view.pitch + pitch, MIN_PITCH, MAX_PITCH),
  };
}

export function isDefaultView(view: View): boolean {
  return view.yaw === DEFAULT_VIEW.yaw && view.pitch === DEFAULT_VIEW.pitch;
}

/**
 * Moves a view toward the usual one, by `ease` (0 to 1), the short way round,
 * snapping once it's close.
 */
export function easeToDefault(view: View, ease: number): View {
  const yaw = wrap(view.yaw + wrap(DEFAULT_VIEW.yaw - view.yaw) * ease);
  const pitch = view.pitch + (DEFAULT_VIEW.pitch - view.pitch) * ease;
  const close =
    Math.abs(yaw - DEFAULT_VIEW.yaw) < 0.01 && Math.abs(pitch - DEFAULT_VIEW.pitch) < 0.005;
  return close ? { ...DEFAULT_VIEW } : { yaw, pitch };
}

/**
 * The transform from world pixels to view pixels: it turns and tilts the
 * plane about `center` (in world pixels), and puts that point at `screen`.
 * The usual view is plain translation.
 */
export function viewMatrix(view: View, center: Point, screen: Point): Matrix {
  const cos = Math.cos(view.yaw);
  const sin = Math.sin(view.yaw);
  // Isometric pixels are half as tall as they are wide, so stretch them back
  // to a top-down plane, turn that, then flatten it to the pitch.
  const stretch = 1 / DEFAULT_VIEW.pitch;
  const tilt = view.pitch;
  const a = cos;
  const b = sin * tilt;
  const c = -sin * stretch;
  const d = cos * stretch * tilt;
  return {
    a,
    b,
    c,
    d,
    e: screen.x - (a * center.x + c * center.y),
    f: screen.y - (b * center.x + d * center.y),
  };
}

/**
 * How tall things standing on the ground look at a pitch, against the usual
 * view: shorter as the view tilts toward straight down, and taller toward
 * side-on, but never shorter than MIN_STAND, so they stay in sight from above.
 */
export function standScale(pitch: number): number {
  const height = (p: number) => Math.sqrt(1 - Math.min(1, p * p));
  return Math.max(MIN_STAND, height(pitch) / height(DEFAULT_VIEW.pitch));
}

/**
 * The transform for drawing something that stands on the ground at `foot`
 * (in world pixels), such as a booth or a person, given the ground's
 * transform `ground` from viewMatrix. It moves the drawing to where `foot`
 * lands on the turned and tilted ground, upright, and shortens it by
 * standScale. In the usual view it is the same as `ground`.
 */
export function standMatrix(view: View, ground: Matrix, foot: Point): Matrix {
  const at = applyMatrix(ground, foot);
  const scale = standScale(view.pitch);
  return { a: 1, b: 0, c: 0, d: scale, e: at.x - foot.x, f: at.y - scale * foot.y };
}

/**
 * The transform, for something standing at `foot` and drawn through
 * standMatrix, from a spot on the unturned ground (in world pixels) to where
 * that spot lands in the drawing's own pixels. It lets a booth or a tent lay
 * its footprint on the turned and tilted ground, so its walls turn with it,
 * while heights stay upright. In the usual view it changes nothing.
 */
export function leanMatrix(view: View, ground: Matrix, foot: Point): Matrix {
  return multiplyMatrix(invertMatrix(standMatrix(view, ground, foot)), ground);
}

/**
 * Whether an upright face, whose outside points along (`x`, `y`) on the
 * unturned plane of tiles, faces the viewer through `lean` from leanMatrix.
 * A face seen edge on doesn't count.
 */
export function facesViewer(lean: Matrix, x: number, y: number): boolean {
  const s = toScreen(x, y);
  return lean.b * s.x + lean.d * s.y > 1e-9;
}

/**
 * Which way a sign along the tiles' x axis runs, through `lean`, as a screen
 * direction as long as the usual view's (0.894, 0.447). With `readable`, a
 * sign seen from behind runs the other way too, as a two-sided sign reads.
 */
export function planeAxis(lean: Matrix, readable = false): Point {
  const s = toScreen(1, 0);
  const length = Math.hypot(s.x, s.y);
  const x = (lean.a * s.x + lean.c * s.y) / length;
  const y = (lean.b * s.x + lean.d * s.y) / length;
  return readable && x < 0 ? { x: -x, y: -y } : { x, y };
}

/**
 * How much taller a circle lying on the ground looks, in a standing drawing's
 * own pixels, than in the usual view: the ground flattens less as the view
 * tilts toward straight down, while the drawing is shortened by standScale.
 */
export function groundFlatten(view: View): number {
  return view.pitch / DEFAULT_VIEW.pitch / standScale(view.pitch);
}

/** The box a box ends up in through a matrix that only moves and scales, such as standMatrix's. */
export function boxThrough(m: Matrix, box: Box): Box {
  const a = applyMatrix(m, { x: box.left, y: box.top });
  const b = applyMatrix(m, { x: box.right, y: box.bottom });
  return {
    left: Math.min(a.x, b.x),
    right: Math.max(a.x, b.x),
    top: Math.min(a.y, b.y),
    bottom: Math.max(a.y, b.y),
  };
}

/**
 * Which way a walker faces on screen once the ground is turned. `back` and
 * `flipped` say which way it faces on the unturned ground: away from the
 * viewer, and toward screen-left.
 */
export function facingOnScreen(
  view: View,
  back: boolean,
  flipped: boolean,
): { back: boolean; flipped: boolean } {
  // Back on the top-down plane, turn it, and see which way it points on screen.
  const x = flipped ? -1 : 1;
  const y = (back ? -1 : 1) / DEFAULT_VIEW.pitch;
  const cos = Math.cos(view.yaw);
  const sin = Math.sin(view.yaw);
  const sx = cos * x - sin * y;
  const sy = sin * x + cos * y;
  return { back: sy < 0, flipped: sx < 0 };
}

export function applyMatrix(m: Matrix, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

/** `m` after `n`: the transform that applies `n`, then `m`. */
export function multiplyMatrix(m: Matrix, n: Matrix): Matrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

export function invertMatrix(m: Matrix): Matrix {
  const det = m.a * m.d - m.b * m.c;
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det,
    f: (m.b * m.e - m.a * m.f) / det,
  };
}

/**
 * Turns screen-relative walking input (right and down) into the input that
 * walks the same way on the unturned plane, for `inputDirection`, so "up"
 * still walks up the screen however the plane is turned. Tilting doesn't
 * change which way is up.
 */
export function inputOnPlane(view: View, right: number, down: number): Point {
  const cos = Math.cos(view.yaw);
  const sin = Math.sin(view.yaw);
  return { x: cos * right + sin * down, y: cos * down - sin * right };
}
