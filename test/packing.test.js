import test from 'node:test';
import assert from 'node:assert/strict';
import {createPuzzle, dimensions, canPlace, isSolved, hint} from '../public/lib/packing.js';

test('seeded manifests vary, reproduce exactly, and tile every level', () => {
  for (const level of [1, 2, 3]) {
    const variants = new Set();
    for (let seed = 0; seed < 240; seed++) {
      const puzzle = createPuzzle(level, seed);
      assert.deepEqual(puzzle, createPuzzle(level, seed));
      variants.add(JSON.stringify(puzzle));
      assert.equal(puzzle.cols, level === 1 ? 6 : 8);
      assert.equal(puzzle.rows, level === 1 ? 3 : 4);
      const count = puzzle.pieces.length;
      assert.ok(level === 1 ? count === 4 : count >= level + 3 && count <= level + 4);
      assert.equal(puzzle.pieces.reduce((sum, p) => sum + p.w * p.h, 0), puzzle.cols * puzzle.rows);
      puzzle.pieces.forEach(({id, w, h}, i) => {
        assert.equal(id, i);
        assert.ok(w <= 4 && h <= 4 && w * h >= 2);
      });
      const placed = [];
      for (let i = 0; i < count; i++) {
        const next = hint(puzzle, placed);
        assert.ok(next);
        assert.ok(canPlace(puzzle, placed, next));
        placed.push(next);
      }
      assert.ok(isSolved(puzzle, placed));
      assert.equal(hint(puzzle, placed), null);
    }
    assert.ok(variants.size > 20);
  }
});

test('first lesson can be packed in tray order without rotation', () => {
  const p = createPuzzle(1, 0);
  const placed = [[0,0],[0,2],[3,0],[5,0]].map(([x,y],id) => ({id,x,y,rotated:false}));
  assert.ok(isSolved(p, placed));
});

test('movement, rotation, invalid positions and dead ends', () => {
  const p = {cols:4, rows:2, pieces:[{id:0,w:2,h:2},{id:1,w:1,h:2},{id:2,w:1,h:2}]};
  const at = (id,x,y,rotated=false) => ({id,x,y,rotated});
  assert.deepEqual(dimensions(p.pieces[1], true), {w:2,h:1});
  const placed = [at(1,1,0),at(2,3,0)];
  assert.equal(hint(p, placed), null);
  assert.ok(canPlace(p, placed, at(1,0,0)));
  assert.ok(hint(p, [at(1,0,0),placed[1]]));
  assert.equal(canPlace(p, placed, at(1,3,0)), false);
  for (const invalid of [at(0,-1,0),at(0,3,0),at(0,0,1),at(0,0.2,0),at(9,0,0),null]) {
    assert.equal(canPlace(p, [], invalid), false);
  }
  for (const invalid of [[at(0,0,0),at(1,0,0)], [at(1,0,0),at(1,3,0)], [at(9,0,0)]]) {
    assert.equal(hint(p, invalid), null);
    assert.equal(isSolved(p, invalid), false);
  }
  assert.equal(isSolved(p, []), false);
});
