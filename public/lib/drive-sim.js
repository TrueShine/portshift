// Local truck axes are right (+X) and rear (+Z). Distances are metres.
const halfWidth = 1.275, halfLength = 4.7, radius = .36;
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
const approach = (x,target,amount) => x+clamp(target-x,-amount,amount);

export function newTruck(x,z,yaw=0) {
  return {x,z,yaw,speed:0,steer:0};
}

export function canPark(x,z,yaw,obstacles) {
  const c=Math.cos(yaw), s=Math.sin(yaw), a=Math.abs(c), b=Math.abs(s);
  for (const box of obstacles) {
    const dx=x-box.x, dz=z-box.z, w=box.w*.5, d=box.d*.5;
    // Separating axes for the world-aligned box and the truck's rotated footprint.
    if (Math.abs(dx)>=w+a*halfWidth+b*halfLength || Math.abs(dz)>=d+b*halfWidth+a*halfLength) continue;
    if (Math.abs(dx*c+dz*s)>=halfWidth+a*w+b*d || Math.abs(-dx*s+dz*c)>=halfLength+b*w+a*d) continue;
    return false;
  }
  return true;
}

export function stepTruck(truck,input,dt,obstacles,loaded=false) {
  const gas=clamp(input.throttle||0,-1,1), turn=clamp(input.steer||0,-1,1);
  const duration=clamp(dt,0,.1), steps=Math.ceil(duration*100), h=duration/steps;
  let impact=0;
  for(let i=0;i<steps;i++) {
    const speed=truck.speed, v=Math.abs(speed);
    truck.steer=approach(truck.steer,turn,h*(turn ? 3.8 : 5.2));
    if(input.brake) truck.speed=approach(speed,0,12*h);
    else if(!gas) truck.speed=approach(speed,0,(.62+.003*v*v)*h);
    else {
      const opposing=gas*speed<0;
      const force=opposing ? 8.4 : gas>0 ? (5.35-.087*v) : 2.7;
      truck.speed=clamp(speed+gas*force*h*(loaded ? .88 : 1),-4.6,loaded?22:23.6);
    }
    const dist=(truck.speed+speed)*.5*h;
    const angle=dist*truck.steer/(6.7+.029*v*v);
    const dx=dist*Math.sin(truck.yaw+angle*.5), dz=-dist*Math.cos(truck.yaw+angle*.5);
    const x=truck.x+dx, z=truck.z+dz, yaw=truck.yaw+angle;
    if(canPark(x,z,yaw,obstacles)) {
      truck.x=x; truck.z=z; truck.yaw=yaw;
    } else {
      impact=Math.max(impact,Math.abs(truck.speed));
      // Keep the tangential component while brushing a wall. A head-on hit stops the truck.
      if(canPark(x,z,truck.yaw,obstacles)) {truck.x=x;truck.z=z;}
      else if(Math.abs(dx)>.3*Math.abs(dist) && canPark(x,truck.z,truck.yaw,obstacles)) truck.x=x;
      else if(Math.abs(dz)>.3*Math.abs(dist) && canPark(truck.x,z,truck.yaw,obstacles)) truck.z=z;
      else {truck.speed=0;break;}
      truck.speed*=Math.exp(-4*h);
    }
  }
  return impact;
}

function circleHits(x,z,w,d) {
  const dx=Math.max(0,Math.abs(x)-w*.5), dz=Math.max(0,Math.abs(z)-d*.5);
  return dx*dx+dz*dz<radius*radius;
}

function walkable(x,z,obstacles,truck) {
  if(truck) {
    const dx=x-truck.x, dz=z-truck.z, c=Math.cos(truck.yaw), s=Math.sin(truck.yaw);
    if(circleHits(dx*c+dz*s,-dx*s+dz*c,halfWidth*2,halfLength*2)) return false;
  }
  return !obstacles.some(box=>circleHits(x-box.x,z-box.z,box.w,box.d));
}

export function walk(person,dx,dz,dt,obstacles,truck) {
  const distance=Math.hypot(dx,dz)*dt;
  const steps=Math.max(1,Math.ceil(distance/.22));
  for(let i=0;i<steps;i++) {
    const x=person.x+dx*dt/steps,z=person.z+dz*dt/steps;
    if(walkable(x,person.z,obstacles,truck)) person.x=x;
    if(walkable(person.x,z,obstacles,truck)) person.z=z;
  }
}

function door(truck,side,offset=0) {
  const c=Math.cos(truck.yaw),s=Math.sin(truck.yaw), x=side*(halfWidth+offset);
  return {x:truck.x+x*c+3.1*s,z:truck.z+x*s-3.1*c};
}

export function nearCab(person,truck) {
  return [-1,1].some(side=>{
    const pt=door(truck,side);
    return Math.hypot(person.x-pt.x,person.z-pt.z)<=3;
  });
}

export function exitCab(truck,obstacles) {
  for(const side of [-1,1]) {
    const pt=door(truck,side,.72);
    if(walkable(pt.x,pt.z,obstacles,truck)) return pt;
  }
  return null;
}
