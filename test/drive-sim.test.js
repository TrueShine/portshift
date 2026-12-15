import test from 'node:test';
import assert from 'node:assert/strict';
import {newTruck,stepTruck,canPark,walk,nearCab,exitCab} from '../public/lib/drive-sim.js';

function run(truck,input,seconds,boxes=[],loaded=false) {
  let hit=0;
  for(let i=0;i<seconds*60;i++) hit=Math.max(hit,stepTruck(truck,input,1/60,boxes,loaded));
  return hit;
}
test('responsive acceleration, speed limits, brakes and weight',()=>{
  const t=newTruck(0,0), heavy=newTruck(0,0);
  run(t,{throttle:1},4);run(heavy,{throttle:1},4,[],true);
  assert.ok(t.speed*3.6>59 && t.speed*3.6<69);
  assert.ok(heavy.speed<t.speed && heavy.speed>t.speed*.8);
  assert.ok(t.z<0 && t.x===0);
  run(t,{throttle:1},12);assert.equal(t.speed,23.6);
  run(t,{},1);assert.ok(t.speed<23.6 && t.speed>18);
  run(t,{brake:true},4);assert.equal(t.speed,0);
  run(t,{throttle:-1},5);assert.equal(t.speed,-4.6);
});
test('steering turns right going forward and left in reverse',()=>{
  const t=newTruck(0,0);
  run(t,{steer:1},1);assert.equal(t.yaw,0);
  run(t,{throttle:1,steer:1},1);assert.ok(t.yaw>0 && t.x>0);
  run(t,{brake:true},1);const angle=t.yaw;
  run(t,{throttle:-1,steer:1},1);assert.ok(t.yaw<angle);
  run(t,{},1);assert.equal(t.steer,0);
});
test('a fast truck stops at a thin wall and reverses away',()=>{
  const t=newTruck(0,0), boxes=[{x:0,z:-8,w:15,d:.04}];
  t.speed=23;
  assert.ok(run(t,{throttle:1},1,boxes)>21);
  assert.ok(t.z> -3.29 && t.z< -3);
  const z=t.z;run(t,{throttle:-1},1,boxes);
  assert.ok(t.z>z+1 && canPark(t.x,t.z,t.yaw,boxes));
});
test('oriented footprint distinguishes an empty corner from the cab',()=>{
  const yaw=Math.PI/4;
  assert.ok(canPark(0,0,yaw,[{x:3,z:3,w:1,d:1}]));
  assert.ok(!canPark(0,0,yaw,[{x:3,z:-3,w:1,d:1}]));
});
test('walking slides along a wall and does not enter the rotated truck',()=>{
  const p={x:0,z:0},box={x:2,z:0,w:.1,d:20};
  walk(p,5,3,1,[box],null);
  assert.ok(p.x>1 && p.x<=1.59 && Math.abs(p.z-3)<.01);
  p.x=0;p.z=5;walk(p,0,-10,1,[],newTruck(0,0,Math.PI/2));
  assert.ok(p.z>=1.63 && p.z<2);
});
test('safe door choice follows rotation and available space',()=>{
  const t=newTruck(3,5,Math.PI/2), left=exitCab(t,[]);
  assert.ok(nearCab(left,t) && left.z<t.z);
  assert.ok(!nearCab({x:t.x-4.5,z:t.z},t));
  const box=p=>({...p,w:1,d:1});
  const right=exitCab(t,[box(left)]);
  assert.ok(nearCab(right,t) && right.z>t.z);
  assert.equal(exitCab(t,[box(left),box(right)]),null);
});

test('angled impact measures normal approach speed and a broken pole lets the truck pass',()=>{
  const t=newTruck(0,0,Math.PI/6), box={x:3.7,z:0,w:.4,d:30};
  t.speed=20;
  const hits=[];
  const speed=stepTruck(t,{},.1,[box],false,(item,v,nx,nz)=>{
    hits.push([v,nx,nz]);item.disabled=true;
  });
  assert.equal(hits.length,1);
  assert.equal(hits[0][0],speed);
  assert.ok(speed>9.5 && speed<10.1);
  assert.deepEqual(hits[0].slice(1),[1,0]);
  assert.ok(t.speed>14 && t.speed<16 && t.x>.7);
});

test('reverse collision uses the rearward approach speed',()=>{
  const t=newTruck(0,0), box={x:0,z:5,w:10,d:.4};
  t.speed=-4;
  let normal;
  const hit=stepTruck(t,{},.1,[box],false,(_box,_speed,nx,nz)=>{normal=[nx,nz];});
  assert.ok(hit>3.8 && hit<=4);
  assert.equal(Math.abs(normal[0]),0);
  assert.equal(normal[1],1);
  assert.equal(t.speed,0);
});

test('foot-only barriers admit trucks, and disabled rotated barriers admit pedestrians',()=>{
  const barrier={x:0,z:0,w:.2,d:10,yaw:Math.PI/2,footOnly:true,disabled:false};
  const p={x:3,z:2};
  assert.ok(canPark(0,0,0,[barrier]));
  walk(p,0,-4,1,[barrier],null);assert.ok(p.z>=.46);
  barrier.disabled=true;
  walk(p,0,-4,1,[barrier],null);assert.ok(p.z<0);
  barrier.disabled=false;barrier.footOnly=false;
  assert.ok(!canPark(4,0,0,[barrier]) && canPark(0,6,0,[barrier]));
});
