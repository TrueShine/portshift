import test from 'node:test';
import assert from 'node:assert/strict';
import {createYard, validMove, move, solved, suggest} from '../public/lib/sort.js';

test('each port has deterministic, varied, solvable six-bay yards', () => {
  for (let port = 0; port < 6; port++) {
    const seen = new Set();
    for (let seed = 0; seed < 32; seed++) {
      const yard = createYard(port, seed);
      assert.deepEqual(yard, createYard(port, seed));
      let {stacks, height, par} = yard;
      assert.equal(stacks.length, 6);
      assert.ok([2,3].includes(height));
      assert.ok(par >= 4);
      seen.add(JSON.stringify(stacks));
      for (let i = 0; i < par; i++) {
        const next = suggest(stacks, height);
        assert.ok(next);
        assert.ok(validMove(stacks, height, next.from, next.to));
        stacks = move(stacks, height, next.from, next.to);
      }
      assert.ok(solved(stacks, height));
      assert.equal(suggest(stacks, height), null);
    }
    assert.ok(seen.size > 6);
  }
});

test('moves preserve inputs, enforce height, and only place on matching tops or empty bays', () => {
  const stacks = [[0,1],[1],[0],[],[],[]];
  assert.deepEqual(move(stacks, 2, 0, 1), [[0],[1,1],[0],[],[],[]]);
  assert.deepEqual(stacks[0], [0,1]);
  for (const [from,to] of [[0,0],[0,2],[1,0],[3,4],[-1,0],[0,6],[0.5,2]]) {
    assert.equal(validMove(stacks, 2, from, to), false);
    assert.throws(() => move(stacks, 2, from, to), RangeError);
  }
  assert.equal(validMove(stacks, 2, 0, 3), true);
  assert.equal(solved([[0],[1],[],[],[],[]], 2), false);
  assert.equal(suggest([[0,1],[1,2],[2,3],[3,4],[4],[0]], 2)?.from !== undefined, true);
  assert.equal(suggest([[0,1],[1,2],[2,3],[3,4],[4,0],[0,2]], 2), null);
  // Valid inventory, three full bays, no matching top on any partial bay.
  assert.equal(suggest([[1,4,0],[2,4,0],[3,4,0],[2,1],[3,2],[1,3]], 3), null);
});

// Independent shortest-path oracle checks all reachable early-game states.
test('hint and par agree with a breadth-first oracle', () => {
  const {stacks, height, par} = createYard(0, 0);
  const key = s => s.map(bay => bay.join('')).sort().join('.');
  const graph = new Map([[key(stacks), {stacks, parents:[]}]]), queue = [key(stacks)];
  for (const node of queue) {
    const current = graph.get(node).stacks;
    for (let from = 0; from < 6; from++) for (let to = 0; to < 6; to++) {
      if (!validMove(current,height,from,to)) continue;
      const next = move(current,height,from,to), k = key(next);
      if (!graph.has(k)) { graph.set(k, {stacks:next,parents:[]}); queue.push(k); }
      graph.get(k).parents.push(node);
    }
  }
  const reverse = [...graph.keys()].filter(k => solved(graph.get(k).stacks,height));
  const distance = new Map(reverse.map(k => [k,0]));
  for (const child of reverse) for (const parent of graph.get(child).parents) {
    if (!distance.has(parent)) {distance.set(parent,distance.get(child)+1); reverse.push(parent);}
  }
  assert.equal(distance.get(key(stacks)), par);
  for (const [k,node] of graph) {
    const next = suggest(node.stacks,height), d = distance.get(k);
    if (d) assert.equal(distance.get(key(move(node.stacks,height,next.from,next.to))),d-1);
    else assert.equal(next,null);
  }
});
