import { bounds,waterline } from './drive-map.js';
import { collapsing } from './drive-collapse.js';
import { tip,transform } from './drive-pose.js';
import { emitFx,stepFx } from './drive-fx.js';

const gravity=9.81;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

function edge(truck) {
  if(truck.x<bounds.left)return [-1,0];
  if(truck.x>bounds.right)return [1,0];
  if(truck.z<bounds.top)return [0,-1];
  if(truck.z>bounds.bottom)return [0,1];
  return null;
}

function breakPole(box,dx,dz,speed) {
  // The overhanging light points west. Depending on the impact direction
  // the housing or the long shaft will be the first part to hit the road.
  let lo=0,hi=Math.acos(-.25/6.77);
  const reach=dx*(dx>0?1.125:2.075)-Math.abs(dz)*.255;
  for(let i=0;i<12;i++){
    const a=(lo+hi)*.5;
    if(.38+7.32*Math.cos(a)+reach*Math.sin(a)>.03)lo=a;else hi=a;
  }
  box.disabled=true;
  box.pole={dx,dz,angle:0,omega:.9+speed*.084,limit:lo,landed:false};
}

export function impacts(state,obstacles,notify) {
  const {truck,fx}=state;
  const stacks=collapsing(state,obstacles,notify);
  const falling=new Set();
  let lastBump=-10;

  function contact(box,speed,nx,nz) {
    if(speed<2.6)return;
    const first=state.now-lastBump>.65;
    if(first) {
      lastBump=state.now;
      if(state.loaded)state.bumps++;
      state.shock=clamp(speed/17,.16,1);
      if(state.loaded && state.bumps===1)notify('note','충돌로 이번 무사고 보너스가 사라졌어요.');
    }
    if(box.kind==='lamp' && speed>=3.2){
      // Blend travel and surface normal so glancing hits knock the post aside.
      const dir=Math.sign(truck.speed);
      const x=nx+.75*dir*Math.sin(truck.yaw),z=nz-.75*dir*Math.cos(truck.yaw);
      const length=Math.hypot(x,z);
      breakPole(box,x/length,z/length,speed);
      falling.add(box);
      lastBump=state.now;
      notify('lamp-break');
      emitFx(fx,'spark',box.x,.5,box.z,-nx,-nz,speed);
    } else if(stacks.strike(box,speed,nx,nz)){
      lastBump=state.now;
      state.shock=Math.max(state.shock,clamp(speed/16,.28,1));
      const normal=Math.abs(nx)>Math.abs(nz)?Math.sign(nx)*Math.PI/2:nz<0?0:Math.PI;
      const side=Math.sin(truck.yaw-normal)<0?-1:1;
      state.focus={at:state.now,x:box.x+nx*2,z:box.z+nz*2,heading:normal+side*1.17};
    } else if(first)notify('bump');
  }

  function updatePoles(dt) {
    for(const box of falling) {
      const p=box.pole;
      p.omega+=1.5*gravity*Math.sin(p.angle)*dt/7.45;
      p.angle+=p.omega*dt;
      if(p.angle<p.limit)continue;
      p.angle=p.limit;
      if(!p.landed) {
        p.landed=true;
        const [x,y,z]=transform(tip(p.dx,p.dz,p.angle,Math.PI),[1.65,7.39,0]);
        emitFx(fx,'glass',box.x+x,y+.38,box.z+z,p.dx,p.dz,p.omega*6);
        notify('pole-land');
        state.shock=Math.max(state.shock,.23);
      }
      p.omega*=-.21;
      if(Math.abs(p.omega)<.16)falling.delete(box);
    }
  }

  function overboard() {
    const direction=edge(truck);
    if(!direction)return;
    const [dx,dz]=direction;
    const vx=Math.sin(truck.yaw)*truck.speed,vz=-Math.cos(truck.yaw)*truck.speed;
    const extent=4.7*Math.abs(dx*Math.sin(truck.yaw)-dz*Math.cos(truck.yaw))+
      1.275*Math.abs(dx*Math.cos(truck.yaw)+dz*Math.sin(truck.yaw));
    // Preserve momentum along the quay, but let even a slow, rear-first
    // plunge clear the concrete lip. Water drag takes over on contact.
    const out=vx*dx+vz*dz;
    const extra=Math.max(0,extent*1.65-out);
    state.water={dx,dz,vx:vx+dx*extra,vz:vz+dz*extra,extent,elapsed:0,duration:3.8,
      angle:0,height:0,dy:0,entry:0,foam:0,speed:Math.abs(truck.speed)};
    if(state.loaded)state.bumps++;
    state.braking=false;
    truck.speed=0;
    notify('overboard');
  }

  function plunge(w,dt) {
    w.elapsed+=dt;
    // Integrate the horizontal drag analytically, independently of frame rate.
    const drag=w.entry?2.95:1.18;
    const k=Math.exp(-drag*dt);
    truck.x+=w.vx*(1-k)/drag;
    truck.z+=w.vz*(1-k)/drag;
    w.vx*=k;w.vz*=k;
    if(!w.entry){
      w.height=-.5*gravity*w.elapsed**2;
      w.dy=-gravity*w.elapsed;
      w.angle=.22*w.elapsed+1.23*w.elapsed**2;
      if(w.height-w.extent*Math.sin(w.angle)>waterline)return;
      w.entry=w.elapsed;
      state.shock=.65;
      const reach=w.extent*.68;
      w.x=truck.x+reach*w.dx;w.z=truck.z+reach*w.dz;
      emitFx(fx,'splash',w.x,waterline,w.z,w.dx,w.dz,w.speed+4);
      notify('splash');
    } else {
      const since=w.elapsed-w.entry;
      w.dy+=(-2.9-w.dy)*(1-Math.exp(-dt*2.3));
      w.height+=w.dy*dt;
      w.angle+=(1.03-w.angle)*(1-Math.exp(-dt*1.37));
      w.foam-=dt;
      if(w.foam<=0){
        w.foam=.115;
        const r=Math.sin(since*5)*1.4;
        emitFx(fx,'foam',truck.x+r*w.dz,waterline,truck.z-r*w.dx,w.dx,w.dz,w.speed);
      }
      if(since>=.34 && since-dt<.34)emitFx(fx,'splash',truck.x,waterline,truck.z,w.dx,w.dz,w.speed*.52);
    }
  }

  function update(dt) {
    state.shock*=Math.exp(-dt*5.1);
    stepFx(fx,dt);
    stacks.update(dt);
    updatePoles(dt);
    if(state.water)plunge(state.water,dt);
  }

  return {contact,overboard,update};
}
