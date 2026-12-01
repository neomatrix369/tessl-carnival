import { describe, expect, it } from 'vitest';
import { floodlightFacing, floodlightSpots } from './floodlights';
import { fieldTrees, floodlightLamps, hedgePieces } from './render';
import {
  applyMatrix,
  DEFAULT_VIEW,
  MAX_PITCH,
  MIN_PITCH,
  standScale,
  viewMatrix,
  type View,
} from './view';
import { layoutMidway, toScreen } from './world';

const map = layoutMidway(['water-cannon', 'roll-and-ring']);

describe('hedgePieces', () => {
  const pieces = hedgePieces(map);

  it('runs round the edge of the midway, a tile at a time', () => {
    for (const piece of pieces) {
      expect(piece.w).toBeLessThanOrEqual(1);
      expect(piece.h).toBeLessThanOrEqual(1);
      const onEdge =
        piece.x < 1 ||
        piece.y < 1 ||
        piece.x + piece.w > map.width - 1 ||
        piece.y + piece.h > map.height - 1;
      expect(onEdge).toBe(true);
    }
  });

  it('leaves the gate open', () => {
    const inGate = pieces.filter(
      (p) => p.y > map.height - 1.5 && p.x + p.w > map.avenueX && p.x < map.avenueX + 2,
    );
    expect(inGate).toEqual([]);
  });

  it('points each piece out of the midway, to its own side', () => {
    for (const piece of pieces) {
      const cx = piece.x + piece.w / 2;
      const cy = piece.y + piece.h / 2;
      if (piece.out.y < 0) expect(cy).toBeLessThan(1);
      if (piece.out.x < 0) expect(cx).toBeLessThan(1);
      if (piece.out.x > 0) expect(cx).toBeGreaterThan(map.width - 1);
      if (piece.out.y > 0) expect(cy).toBeGreaterThan(map.height - 1);
    }
  });
});

describe('fieldTrees', () => {
  it('stands every tree outside the hedge, on the side it says', () => {
    const trees = fieldTrees(map);
    expect(trees.length).toBeGreaterThan(0);
    for (const tree of trees) {
      if (tree.out.y < 0) expect(tree.y).toBeLessThan(0);
      if (tree.out.x < 0) expect(tree.x).toBeLessThan(0);
    }
  });
});

describe('floodlightLamps', () => {
  const spots = floodlightSpots(map);
  const groundFor = (view: View) =>
    viewMatrix(view, { x: 0, y: (map.height * 16) / 2 }, { x: 400, y: 300 });
  const views: View[] = [];
  for (let turn = 0; turn < 16; turn++)
    for (const pitch of [MIN_PITCH, 0.35, DEFAULT_VIEW.pitch, 0.75, MAX_PITCH])
      views.push({ yaw: ((turn - 8) * Math.PI) / 8, pitch });

  it('keeps the lamps on top of their masts from every side and tilt', () => {
    for (const view of views) {
      const ground = groundFor(view);
      for (const spot of spots) {
        const foot = applyMatrix(ground, toScreen(spot.x, spot.y));
        const { center } = floodlightLamps(view, ground, spot, floodlightFacing(spot, map));
        expect(center.x).toBeCloseTo(foot.x);
        expect(foot.y - center.y).toBeCloseTo(90 * standScale(view.pitch));
      }
    }
  });

  it('puts the lamps where the usual view always had them', () => {
    const ground = groundFor(DEFAULT_VIEW);
    for (const spot of spots) {
      const top = applyMatrix(ground, toScreen(spot.x, spot.y));
      const { center } = floodlightLamps(DEFAULT_VIEW, ground, spot, floodlightFacing(spot, map));
      expect(center.x).toBeCloseTo(top.x);
      expect(center.y).toBeCloseTo(top.y - 90);
    }
  });

  it('lines the lamps up along the bank, which turns with the ground', () => {
    const spot = spots[0];
    const facing = floodlightFacing(spot, map);
    const across = (yaw: number) => {
      const view = { yaw, pitch: DEFAULT_VIEW.pitch };
      const { lamps } = floodlightLamps(view, groundFor(view), spot, facing);
      return { x: lamps[3].x - lamps[0].x, y: lamps[3].y - lamps[0].y };
    };
    const still = across(0);
    const turned = across(Math.PI / 2);
    expect(Math.hypot(still.x, still.y)).toBeGreaterThan(5);
    expect(Math.abs(turned.x - still.x) + Math.abs(turned.y - still.y)).toBeGreaterThan(5);
  });

  it('shows the lamps to a viewer in front of them, and the back of the bank from behind', () => {
    const [back, , , front] = spots;
    const sees = (yaw: number, spot = back) => {
      const view = { yaw, pitch: DEFAULT_VIEW.pitch };
      return floodlightLamps(view, groundFor(view), spot, floodlightFacing(spot, map)).facesViewer;
    };
    expect(sees(0, back)).toBe(true);
    expect(sees(0, front)).toBe(false);
    expect(sees(Math.PI, back)).toBe(false);
    expect(sees(Math.PI, front)).toBe(true);
  });
});
