import { describe, expect, it } from 'vitest';
import { fieldTrees, hedgePieces } from './render';
import { layoutMidway } from './world';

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
