import test from 'node:test';
import assert from 'node:assert/strict';
import {routeTo,roadsX,roadsZ} from '../public/lib/drive-map.js';

test('routes directly along a quay even between two intersections',()=>{
  const from={x:-136,z:53},to={x:-136,z:-131};
  assert.deepEqual(routeTo(from,to),[from,to]);
  assert.deepEqual(routeTo(from,from),[from]);
});
test('parallel streets route through the nearest useful intersection',()=>{
  const from={x:-136,z:53},to={x:-38,z:56};
  assert.deepEqual(routeTo(from,to),[from,{x:-136,z:24},{x:-38,z:24},to]);
});
test('route on perpendicular streets turns once and preserves an off-road start',()=>{
  const from={x:-130,z:53},to={x:100,z:130};
  assert.deepEqual(routeTo(from,to),[from,{x:-136,z:53},{x:-136,z:130},to]);
  assert.deepEqual(routeTo(from,null),[]);
});
test('road segments join all intersections by their Manhattan distance',()=>{
  for(const x of roadsX)for(const z of roadsZ)for(const tx of roadsX)for(const tz of roadsZ){
    const path=routeTo({x,z},{x:tx,z:tz});
    const length=path.slice(1).reduce((sum,p,i)=>{
      const last=path[i];
      assert.ok((last.x===p.x && roadsX.includes(p.x))||(last.z===p.z && roadsZ.includes(p.z)));
      return sum+Math.hypot(p.x-last.x,p.z-last.z);
    },0);
    assert.equal(length,Math.abs(tx-x)+Math.abs(tz-z));
  }
});
