import {berths, warehouses, streetPlan} from './drive-world.js';
import {canPark, exitCab, nearCab, newTruck, stepTruck, walk} from './drive-sim.js';
import {roadsX,roadsZ,routeTo} from './drive-map.js';
import {impacts} from './drive-impacts.js';

const items=['냉동 수산물','자동차 부품','전자제품','의류','산업 기계','과일'];
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const points=[...berths,...warehouses];
const offset=[0,3,5,1,2,4];

export function dispatch(index,runs) {
  // Always start with a straight introductory drive. Later manifests require
  // crossings, left and right turns, and returning to other quays.
  const first=runs===0;
  const from=berths[first ? 0 : (runs+index)%3];
  const to=warehouses[first ? 0 : 1+(runs-1+offset[index])%5];
  const cargo=items[(index+runs)%items.length];
  const fee=(35+Math.floor((Math.abs(from.x-to.x)+Math.abs(from.z-to.z))/12))*1000;
  return {from,to,cargo,fee,color:(index+runs*3)%5};
}

function offers(index,runs) {
  const jobs=[];
  // The initial haul can share a quay with one of the three rotating offers.
  const first=runs===0?0:1+(runs-1)%30;
  for(let i=0;i<=berths.length && jobs.length<berths.length;i++){
    const job=dispatch(index,first+i);
    if(!jobs.some(other=>other.from===job.from))jobs.push(job);
  }
  return jobs;
}

function makeTraffic() {
  const cars=[];
  const tints=[[1,1,1],[.96,1.15,1.25],[.74,.86,1.1],[1.13,1.04,.85]];
  for(const [a,b,c,d,n] of [[-38,65,-76,130,4],[65,170,-179,24,4],[-38,170,130,197,3]]){
    const trail=[{x:a+2.9,z:d-2.9},{x:a+2.9,z:c+2.9},{x:b-2.9,z:c+2.9},{x:b-2.9,z:d-2.9}];
    for(let k=0;k<n;k++){
      const p=trail[k],q=trail[(k+1)%4],f=.13+((k*31+n*13)%7)*.102;
      const car={x:p.x+(q.x-p.x)*f,z:p.z+(q.z-p.z)*f,yaw:Math.atan2(q.x-p.x,p.z-q.z),
        kind:(k+n)%2,dye:tints[k],trail,leg:(k+1)%4,v:6.1+k*.65,w:2,d:4.6};
      cars.push(car);
    }
  }
  return cars;
}

function trafficStep(cars,truck,person,dt) {
  for(const car of cars){
    const next=car.trail[car.leg];
    if(length(next,car)<3.8)car.leg=(car.leg+1)%4;
    const dest=car.trail[car.leg];
    const yaw=Math.atan2(dest.x-car.x,car.z-dest.z);
    const angle=Math.atan2(Math.sin(yaw-car.yaw),Math.cos(yaw-car.yaw));
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw);
    function ahead(obj,minimum) {
      const dx=obj.x-car.x,dz=obj.z-car.z;
      const f=dx*s-dz*c;
      return f>0 && f<minimum && Math.abs(dx*c+dz*s)<(obj===truck?4.8:2.5);
    }
    if(ahead(truck,9) || (person && ahead(person,6)) || cars.some(b=>b!==car && ahead(b,5.4)))continue;
    car.yaw+=Math.sign(angle)*Math.min(Math.abs(angle),dt*1.7);
    const delta=car.v*dt*(Math.abs(angle)>.17 ? .68 : 1);
    car.x+=Math.sin(car.yaw)*delta;car.z-=Math.cos(car.yaw)*delta;
  }
}

export function hauling(index,record,notify) {
  const plan=streetPlan(index);
  const truck=newTruck(-136,101);
  const person={x:-138.65,z:98.15,yaw:1.18};
  const traffic=makeTraffic();
  const obstacles=[...plan.obstacles,...traffic];
  const jobs=offers(index,record.runs);
  const state={truck,person,driving:false,loaded:false,transfer:null,jobs,contract:jobs[0],delivered:new Map(),
    traffic,plan,points,spin:0,braking:false,now:0,phase:0,stride:0,record:{...record},bumps:0,
    water:null,wake:null,fx:[],shock:0,focus:null};
  const damage=impacts(state,obstacles,notify);
  let steps=0,assist=false,passThrough=false;
  const destination=()=>state.loaded ? state.contract.to : state.contract.from;
  function selectJob(id) {
    if(state.water || state.loaded || state.transfer || !state.jobs[id])return false;
    state.contract=state.jobs[id];
    assist=passThrough=false;
    return true;
  }
  function goal() {
    if(state.driving)return destination();
    return {x:truck.x+3.1*Math.sin(truck.yaw),z:truck.z-3.1*Math.cos(truck.yaw),label:'내 트럭'};
  }
  const route=()=>state.driving ? routeTo(truck,destination()) : [person,goal()];
  function prompt() {
    if(state.water)return '도로 복귀';
    if(state.transfer)return state.transfer.loading?'상차 중':'하차 중';
    if(!state.driving)return nearCab(person,truck)?'트럭 탑승':'';
    if(Math.abs(truck.speed)>1.6)return '';
    if(length(truck,destination())<9)return state.loaded?'배송 완료':'컨테이너 상차';
    return '트럭에서 내리기';
  }
  function interact(exit=false) {
    if(state.water){if(!exit)recover();return;}
    if(state.transfer)return;
    if(!state.driving){
      if(!nearCab(person,truck)){notify('note','트럭 운전석 옆으로 이동하세요.');return;}
      state.driving=true;
      state.stride=0;
      notify('door');
      return;
    }
    if(Math.abs(truck.speed)>1.6){notify('note','브레이크를 밟고 정차하세요.');return;}
    truck.speed=0;
    if(!exit && length(truck,destination())<9){
      state.transfer={loading:!state.loaded,elapsed:0,duration:state.loaded?1.95:1.8};
      assist=false;
      notify('transfer');
      return;
    }
    const position=exitCab(truck,obstacles);
    if(!position){notify('note','차량 양쪽에 내릴 공간이 없어요.');return;}
    Object.assign(person,position,{yaw:truck.yaw});
    state.driving=false;
    notify('door');
  }

  function finishTransfer() {
    state.transfer=null;
    state.loaded=!state.loaded;
    if(state.loaded){
      state.bumps=0;
      notify('land');
      notify('note',state.contract.cargo+' 상차 완료 · '+state.contract.to.label+'로 출발하세요.');
    } else {
      const bonus=state.bumps===0?10000:0;
      const fare=state.contract.fee+bonus;
      state.delivered.set(state.contract.to,state.contract.color);
      state.record.runs++;
      state.record.won+=fare;
      state.jobs=offers(index,state.record.runs);
      state.contract=state.jobs[0];
      notify('paid',{fare,bonus});
    }
  }

  function recover() {
    if(state.transfer)return;
    // Restore the current job on the closest unobstructed stretch of road.
    const choices=[];
    for(const x of roadsX)for(let z=-174;z<=190;z+=8)choices.push({x,z,north:true});
    for(const z of roadsZ)for(let x=-132;x<=170;x+=8)choices.push({x,z,north:false});
    choices.sort((a,b)=>length(a,truck)-length(b,truck));
    for(const p of choices) {
      const next=routeTo(p,destination())[1] || destination();
      const yaw=p.north ? (next.z>p.z?Math.PI:0) : (next.x>p.x?Math.PI/2:-Math.PI/2);
      if(!canPark(p.x,p.z,yaw,obstacles))continue;
      Object.assign(truck,newTruck(p.x,p.z,yaw));
      if(!state.driving)Object.assign(person,exitCab(truck,obstacles),{yaw});
      assist=passThrough=false;
      state.braking=false;
      state.shock=0;
      state.focus=null;
      if(state.water){
        state.water=null;
        state.fx.length=0;
        notify('rescue');
        notify('note',state.loaded?'화물을 구조했어요. 이번 배송은 기본 운송료만 받아요.':'트럭을 구조했어요. 다시 출발하세요.');
        return;
      }
      notify('note','가까운 도로로 복귀했어요.');
      return;
    }
  }

  function step(input,dt) {
    if(dt<=0)return;
    state.now+=dt;
    trafficStep(traffic,truck,state.driving?null:person,dt);
    damage.update(dt);
    if(state.water){
      if(state.water.elapsed>=state.water.duration)recover();
      return;
    }
    if(state.transfer) {
      state.transfer.elapsed+=dt;
      if(state.transfer.elapsed>=state.transfer.duration)finishTransfer();
      return;
    }
    if(!state.driving) {
      const speed=input.run?6.1:3.7;
      const dx=input.steer,dz=-input.throttle;
      const n=Math.hypot(dx,dz),k=speed/Math.max(1,n);
      if(n>.02){
        const x=(dx*Math.cos(input.yaw)-dz*Math.sin(input.yaw))*k;
        const z=(dx*Math.sin(input.yaw)+dz*Math.cos(input.yaw))*k;
        const pos={x:person.x,z:person.z};
        walk(person,x,z,dt,obstacles,truck);
        const moved=length(pos,person);
        person.yaw=Math.atan2(x,-z);
        state.phase+=moved*2.95;
        steps+=moved;
        if(steps>1.06){steps=0;notify('step');}
      }
      state.stride+=(Math.min(1,n)-state.stride)*Math.min(1,dt*14);
      return;
    }

    // Brake assist catches the big rig at a marked bay. Tapping the gas
    // again lets the driver continue past the stop without accepting the job.
    const target=destination();
    const range=length(truck,target);
    const dx=target.x-truck.x,dz=target.z-truck.z;
    const along=dx*Math.sin(truck.yaw)-dz*Math.cos(truck.yaw);
    const cross=Math.abs(dx*Math.cos(truck.yaw)+dz*Math.sin(truck.yaw));
    if(range>30)passThrough=false;
    if(!passThrough && !assist && truck.speed>.1 && cross<7 && along>0 && along<=truck.speed**2/24+2.1){
      assist=true;
      notify('air');
    }
    if(assist && range<9 && Math.abs(truck.speed)<.01 && input.throttle<=0) {
      assist=false;passThrough=true;
    }
    if(assist && (range>32 || (truck.speed===0 && range>=9)))assist=false;
    const wasBraking=state.braking;
    state.braking=input.brake || assist || (truck.speed>0 && input.throttle<0);
    if(input.brake && !wasBraking && Math.abs(truck.speed)>3)notify('air');
    stepTruck(truck,assist?{brake:true}:input,dt,obstacles,state.loaded,damage.contact);
    state.spin+=truck.speed*dt/.53;
    damage.overboard();
  }

  return {state,step,goal,route,prompt,interact,recover,selectJob};
}
