import test from 'node:test';
import assert from 'node:assert/strict';
import {ports, bestOf, rating, packingScore} from '../public/lib/ports.js';
import {advance, makeRig, evaluateDrop, craneScore, schedule, lanes} from '../public/lib/crane.js';

test('every port gives balanced, reproducible stacks of at most three', () => {
  for (const p of ports) for(let seed = 0; seed < 100; seed++) {
    const queue = schedule(p.count,seed);
    assert.deepEqual(queue, schedule(p.count,seed));
    assert.equal(queue.length, p.count);
    const heights = [0,0,0];
    queue.forEach((lane,i) => {
      assert.notEqual(lane,queue[i-1]);
      heights[lane]++;
      assert.ok(Math.max(...heights) <= 3);
      assert.ok(Math.max(...heights) - Math.min(...heights) <= 1);
    });
  }
});

test('all three targets pass through a perfect and an ordinary catch window, even at 20 fps', () => {
  for (const port of ports) for (const fps of [20,30,60,120]) {
    const rig = makeRig();
    const scores = lanes.map(() => new Set());
    for (let t=0; t<8*fps; t++) {
      advance(rig, 1/fps, port.speed);
      assert.ok(Math.abs(rig.x) < 1.7);
      scores.forEach((set,i) => {
        const result = evaluateDrop(rig.x,i,port.level);
        set.add(result.perfect ? 'center' : result.hit ? 'edge' : 'miss');
      });
    }
    for(const results of scores) assert.equal(results.size,3);
  }
});

test('scoring is normalized per port, with a time tie-break', () => {
  assert.equal(evaluateDrop(0,1,3).value,100);
  assert.equal(evaluateDrop(0,0,1).hit,false);
  assert.equal(evaluateDrop(.4,1,1).hit,true);
  assert.equal(evaluateDrop(.4,1,3).hit,false);
  for(const port of ports) {
    assert.equal(craneScore(port.count*100,port.count,0),1000);
    assert.equal(craneScore(port.count*100,port.count,1),940);
  }
  assert.equal(packingScore(0,0),1000);
  assert.equal(packingScore(1,1),850);
  assert.equal(packingScore(200,50),300);
  assert.deepEqual([300,699,700,899,900,1000].map(rating),[1,1,2,2,3,3]);
  const old = {score:850,seconds:30};
  const fast = {score:850,seconds:25};
  assert.equal(bestOf(old,fast),fast);
  assert.equal(bestOf(old,{score:800,seconds:15}),old);
});
