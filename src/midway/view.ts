/**
 * The angle the midway is seen from. The map is drawn flat in isometric
 * screen pixels; the view turns that flat plane round (yaw) and tilts it
 * between a top-down view and a low side-on view (pitch). It never tilts past
 * side-on, so nobody sees the midway from underneath. The booths and people
 * are drawn flat on the plane, so it turns no further than MAX_YAW either way:
 * any further and their signs would read upside down.
 *
 * `pitch` is how tall the ground looks against its width: 0.5 is the usual
 * isometric view, 1 looks straight down and MIN_PITCH is nearly side-on.
 */

import type { Point } from './world';

export interface View {
  /** Radians the plane is turned, clockwise on screen. */
  yaw: number;
  pitch: number;
}

/** The usual isometric view, and the one games open from. */
export const DEFAULT_VIEW: View = { yaw: 0, pitch: 0.5 };
export const MIN_PITCH = 0.2;
export const MAX_PITCH = 1;
export const MAX_YAW = Math.PI / 3;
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

/** Turns and tilts a view, keeping it between top-down and side-on, and within MAX_YAW. */
export function turnView(view: View, yaw: number, pitch: number): View {
  return {
    yaw: clamp(view.yaw + yaw, -MAX_YAW, MAX_YAW),
    pitch: clamp(view.pitch + pitch, MIN_PITCH, MAX_PITCH),
  };
}

export function isDefaultView(view: View): boolean {
  return view.yaw === DEFAULT_VIEW.yaw && view.pitch === DEFAULT_VIEW.pitch;
}

/** Moves a view toward the usual one, by `ease` (0 to 1), snapping once it's close. */
export function easeToDefault(view: View, ease: number): View {
  const yaw = view.yaw + (DEFAULT_VIEW.yaw - view.yaw) * ease;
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

export function applyMatrix(m: Matrix, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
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
