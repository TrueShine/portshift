import test from 'node:test';
import assert from 'node:assert/strict';
import {hauling} from '../public/lib/haul.js';
import {canPark,newTruck} from '../public/lib/drive-sim.js';
import {bounds,roadsX,roadsZ,waterline} from '../public/lib/drive-map.js';
import {collapsing} from '../public/lib/drive-collapse.js';
import {emitFx,stepFx} from '../public/lib/drive-fx.js';
import {tip,rotation,transform,compose} from '../public/lib/drive-pose.js';

const idle={throttle:0,steer:0,yaw:0};
const right={...idle,throttle:1,steer:1};
const left={...right,steer:-1};
function boarded(index=0) {
  const cues=[];
  const game=hauling(index,{runs:0,won:0},(name,data)=>cues.push({name,data}));
  game.interact();
  return {game,s:game.state,events:name=>cues.filter(e=>e.name===name)};
}
function drive(game,frames,input=idle,fps=60) {
  for(let i=0;i<frames;i++)game.step(input,1/fps);
}

test('the first right turn breaks a pole, tips three layers and knocks on into the next row',()=>{
  for(const [index,fps] of [10,20,24,30,60,120].entries()){
    const {game,s,events}=boarded(index);
    const stack=s.plan.obstacles.find(o=>o.kind==='stack' && o.x===-118);
    const pole=s.plan.obstacles.find(o=>o.kind==='lamp' && o.z===92.3);
    drive(game,Math.ceil(fps*2.85),right,fps);
    assert.equal(events('lamp-break').length,1);
    assert.ok(pole.disabled && pole.pole.angle>0);
    assert.ok(stack.disabled);
    assert.equal(events('container-hit').length,1);
    assert.equal(stack.layers.length,3);
    assert.ok(stack.layers.every(b=>b.body?.angle>0));
    for(let i=0;i<fps*12;i++){
      game.step(idle,1/fps);
      assert.ok(canPark(s.truck.x,s.truck.z,s.truck.yaw,s.plan.obstacles),'truck is not trapped');
    }
    assert.equal(events('pole-land').length,1);
    assert.ok(pole.pole.landed && pole.pole.angle>1.2);
    assert.ok(events('container-land').length);
    assert.ok(stack.layers[2].body.cy<4.5);
    const bodies=s.plan.boxes.filter(b=>b.body).map(b=>b.body);
    assert.ok(bodies.length>3);
    for(const b of bodies){
      assert.ok(b.hitbox.bottom>-.09);
      assert.ok(Number.isFinite(b.u+b.cy+b.angle));
      assert.ok(b.sleeping,'settled boxes leave the solver');
    }
    assert.equal(s.fx.length,0);
    const fallen=stack.layers[0].body.hitbox;
    assert.ok(!fallen.disabled && !canPark(fallen.x,fallen.z,0,s.plan.obstacles));
    game.recover();
    assert.ok(pole.disabled && stack.disabled,'road recovery keeps the wreckage');
    const fresh=boarded(index).s;
    assert.equal(fresh.plan.boxes.some(b=>b.body),false);
    assert.equal(fresh.plan.obstacles.some(o=>o.pole),false);
  }
});

test('parking-speed taps stop the truck without destroying the yard',()=>{
  for(const [x,z,speed] of [[-129.45,92.3,2],[-124.08,97,3.8]]){
    const {game,s,events}=boarded();
    Object.assign(s.truck,{x,z,speed,yaw:Math.PI/2});
    drive(game,18);
    assert.equal(s.truck.speed,0);
    assert.equal(s.plan.obstacles.some(b=>b.disabled),false);
    assert.equal(events('lamp-break').length+events('container-hit').length,0);
  }
});

test('the first left turn plunges, sprays and automatically returns a stopped truck',()=>{
  for(const fps of [10,24,60,120]){
    const {game,s,events}=boarded();
    drive(game,Math.ceil(3.65*fps),left,fps);
    assert.ok(s.water && s.truck.x<bounds.left);
    assert.ok(s.water.height<0 && s.water.angle>0);
    assert.ok(s.fx.some(p=>p.form==='spray'));
    assert.equal(game.prompt(),'도로 복귀');
    assert.equal(game.selectJob(1),false);
    game.interact(true);
    assert.ok(s.driving && s.water);
    drive(game,Math.floor(2.2*fps),idle,fps);
    assert.ok(s.water.height<waterline-5);
    drive(game,Math.ceil(1.2*fps),idle,fps);
    assert.equal(events('splash').length,1);
    assert.equal(events('rescue').length,1);
    assert.equal(s.water,null);
    assert.ok(roadsX.includes(s.truck.x) || roadsZ.includes(s.truck.z));
    assert.ok(canPark(s.truck.x,s.truck.z,s.truck.yaw,s.plan.obstacles));
    assert.equal(s.truck.speed,0);
    assert.equal(s.fx.length,0);
    assert.equal(s.record.runs,0);
    drive(game,10,{...idle,throttle:1});
    assert.ok(s.truck.speed>0);
  }
});

test('all four edges allow a plunge, including in reverse, with immediate rescue via action or reset',()=>{
  for(const [x,z,yaw,speed] of [[-151.9,117,-Math.PI/2,8],[205.9,53,Math.PI/2,8],
    [4,-214.9,0,8],[4,214.9,0,-4]]){
    const {game,s,events}=boarded();
    Object.assign(s.truck,{x,z,yaw,speed});
    drive(game,6);
    assert.ok(s.water);
    if(x===4)game.recover();else game.interact();
    assert.ok(s.driving && !s.water);
    assert.equal(events('rescue').length,1);
    assert.equal(s.truck.speed,0);
    assert.equal(s.record.won,0);
    assert.ok(canPark(s.truck.x,s.truck.z,s.truck.yaw,s.plan.obstacles));
  }
});

test('a loaded truck keeps its freight after rescue but earns only the base fare',()=>{
  const {game,s,events}=boarded(4);
  const contract=s.contract;
  Object.assign(s.truck,{x:contract.from.x,z:contract.from.z});
  game.interact();
  drive(game,120);
  assert.ok(s.loaded);
  Object.assign(s.truck,{x:-151.9,z:97,yaw:-Math.PI/2,speed:11});
  drive(game,255);
  assert.ok(s.driving && s.loaded && !s.water && s.bumps>0);
  assert.equal(s.contract,contract);
  assert.equal(events('paid').length,0);
  Object.assign(s.truck,{x:contract.to.x,z:contract.to.z});
  game.interact();drive(game,130);
  assert.deepEqual(events('paid').map(e=>e.data),[{fare:contract.fee,bonus:0}]);
  assert.deepEqual(s.record,{runs:1,won:contract.fee});
});

test('loose containers that go over the quay submerge and leave no floating obstacle',()=>{
  const layers=[0,2.55,5.1].map(y=>({x:bounds.right-2,z:20,y}));
  const stack={kind:'stack',x:layers[0].x,z:20,w:2.46,d:6.1,h:7.65,layers};
  const s={truck:newTruck(194,20,Math.PI/2),plan:{obstacles:[stack]},fx:[],now:0,shock:0};
  const events=[];
  const stacks=collapsing(s,[stack],cue=>events.push(cue));
  stacks.strike(stack,19,1,0);
  for(let i=0;i<500;i++){s.now+=.01;stacks.update(.01);}
  assert.ok(events.includes('splash'));
  assert.ok(layers[2].body.hitbox.sunk && layers[2].body.hitbox.disabled);
  assert.equal(s.plan.obstacles.some(b=>b.x>bounds.right && !b.disabled),false);
});

test('eastbound traffic uses local dimensions with the heading applied just once',()=>{
  const {game,s}=boarded();
  drive(game,3);
  const car=s.traffic.find(o=>Math.abs(o.yaw-Math.PI/2)<.001);
  assert.ok(car);
  assert.ok(canPark(car.x,car.z+6.1,0,[car]));
  assert.equal(canPark(car.x+2.9,car.z,0,[car]),false);
});

test('rotations keep the wheels, cab and cargo rigid while the truck tips',()=>{
  const yaw=1.19,pose=tip(.8,-.6,.83,yaw);
  const offset=[1.02,.53,-3.24];
  const wheel=compose(pose,rotation(.13,2.4));
  for(const m of [pose,wheel]){
    assert.ok(Math.abs(Math.hypot(...transform(m,offset))-Math.hypot(...offset))<1e-10);
  }
  const up=transform(pose,[0,1,0]);
  assert.ok(up[0]>0 && up[2]<0);
});

test('sustained effects stay within the particle cap and expire',()=>{
  const fx=[];
  for(const kind of ['splash','foam','spark','glass','dust','clang','splash','splash']){
    emitFx(fx,kind,0,0,0,1,0,23);
  }
  assert.ok(fx.length>0 && fx.length<=144);
  for(let i=0;i<200;i++)stepFx(fx,.02);
  assert.equal(fx.length,0);
});
