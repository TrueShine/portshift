import test from 'node:test';
import assert from 'node:assert/strict';
import { hauling,dispatch } from '../public/lib/haul.js';
import { streetPlan, warehouses, berths } from '../public/lib/drive-world.js';
import { canPark } from '../public/lib/drive-sim.js';
import { routeTo } from '../public/lib/drive-map.js';

const input={throttle:1,steer:0,brake:false,yaw:0,run:false};
const idle={...input,throttle:0};

test('the dispatch board offers a job at every quay, then locks the cargo in transit',()=>{
  for(let index=0;index<6;index++)for(const runs of [0,1,2,29,30,31,900]){
    const game=hauling(index,{runs,won:0},()=>{});
    const s=game.state;
    assert.equal(new Set(s.jobs.map(j=>j.from)).size,3);
    assert.deepEqual(s.contract,dispatch(index,runs));
    assert.equal(game.selectJob(6),false);
    assert.ok(game.selectJob(2));
    assert.equal(s.contract,s.jobs[2]);
    game.interact();
    assert.deepEqual(game.goal(),s.jobs[2].from);
    Object.assign(s.truck,{x:s.contract.from.x,z:s.contract.from.z});
    game.interact();
    assert.equal(game.selectJob(0),false);
    for(let i=0;i<22;i++)game.step(idle,.1);
    assert.equal(s.loaded,true);
    assert.equal(game.selectJob(1),false);
    assert.equal(game.goal(),s.jobs[2].to);
  }
});

test('all six ports have a playable first haul, and only the confirmed delivery credits a fare',()=>{
  for(let index=0;index<6;index++){
    const receipts=[];
    const save={runs:0,won:0};
    const game=hauling(index,save,(cue,value)=>{if(cue==='paid')receipts.push(value);});
    assert.equal(game.prompt(),'트럭 탑승');
    game.interact();
    assert.equal(game.state.driving,true);
    for(const action of ['컨테이너 상차','배송 완료']){
      const dt=1/[20,30,60][index%3];
      for(let i=0;i<30/dt && game.prompt()!==action;i++)game.step(input,dt);
      assert.equal(game.prompt(),action);
      assert.equal(receipts.length,0);
      game.interact();
      game.interact();
      assert.ok(game.state.transfer);
      for(let i=0;i<2/dt;i++)game.step(idle,dt);
    }
    assert.deepEqual(receipts,[{fare:60000,bonus:10000}]);
    assert.deepEqual(game.state.record,{runs:1,won:60000});
    assert.equal(game.state.delivered.get(warehouses[0]),index%5);
    assert.deepEqual(save,{runs:0,won:0});
    assert.equal(game.state.loaded,false);
    assert.notEqual(game.state.contract.to,warehouses[0]);
    game.interact(true);
    assert.equal(game.state.driving,false);
    assert.equal(game.prompt(),'트럭 탑승');
  }
});

test('delivery routes and all loading pads are physically unobstructed',()=>{
  for(let index=0;index<6;index++){
    const {obstacles}=streetPlan(index);
    for(const from of berths)for(const to of warehouses){
      const path=routeTo(from,to);
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],yaw=Math.atan2(b.x-a.x,a.z-b.z);
        const n=Math.ceil(Math.hypot(b.z-a.z,b.x-a.x)/3);
        for(let j=0;j<=n;j++){
          assert.equal(canPark(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n,yaw,obstacles),true);
        }
      }
    }
    const jobs=Array.from({length:16},(_,r)=>dispatch(index,r));
    assert.equal(new Set(jobs.map(m=>m.from)).size,3);
    assert.equal(new Set(jobs.map(m=>m.to)).size,6);
  }
});

test('road recovery and getting out preserve the current freight and never credit a second fare',()=>{
  const game=hauling(2,{runs:3,won:250000},()=>{});
  const s=game.state;
  game.interact();
  Object.assign(s.truck,{x:s.contract.from.x,z:s.contract.from.z});
  game.interact();
  for(let i=0;i<100;i++)game.step(idle,.02);
  assert.ok(s.loaded);
  game.interact(true);
  game.recover();
  game.interact();
  assert.ok(s.loaded && s.driving);
  const fee=s.contract.fee;
  Object.assign(s.truck,{x:s.contract.to.x,z:s.contract.to.z});
  s.bumps=1;
  game.interact();
  for(let i=0;i<100;i++)game.step(idle,.02);
  assert.equal(s.record.runs,4);
  assert.equal(s.record.won,250000+fee);
});
