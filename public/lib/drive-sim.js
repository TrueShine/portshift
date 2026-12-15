// Local truck axes are right (+X) and rear (+Z). Distances are metres.
const halfWidth = 1.275, halfLength = 4.7, radius = .36;
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
const approach = (x,target,amount) => x+clamp(target-x,-amount,amount);

export function newTruck(x,z,yaw=0) {
  return {x,z,yaw,speed:0,steer:0};
}

// The shallowest separating axis gives the contact normal for two oriented rectangles.
function contactAt(x,z,yaw,obstacles) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  const extentX=Math.abs(c)*halfWidth+Math.abs(s)*halfLength;
  const extentZ=Math.abs(s)*halfWidth+Math.abs(c)*halfLength;
  for(const box of obstacles) {
    if(box.disabled || box.footOnly) continue;
    const dx=box.x-x, dz=box.z-z, w=box.w*.5, d=box.d*.5;
    const bx=box.yaw ? Math.cos(box.yaw) : 1, bz=box.yaw ? Math.sin(box.yaw) : 0;
    if(Math.abs(dx)>=extentX+Math.abs(bx)*w+Math.abs(bz)*d ||
       Math.abs(dz)>=extentZ+Math.abs(bz)*w+Math.abs(bx)*d) continue;
    const right=c*bx+s*bz, rear=c*bz-s*bx;
    const along=dx*bx+dz*bz, across=-dx*bz+dz*bx;
    const lateral=dx*c+dz*s, longitudinal=-dx*s+dz*c;
    const p=w+Math.abs(right)*halfWidth+Math.abs(rear)*halfLength-Math.abs(along);
    const q=d+Math.abs(rear)*halfWidth+Math.abs(right)*halfLength-Math.abs(across);
    const u=halfWidth+Math.abs(right)*w+Math.abs(rear)*d-Math.abs(lateral);
    const v=halfLength+Math.abs(rear)*w+Math.abs(right)*d-Math.abs(longitudinal);
    const depth=Math.min(p,q,u,v);
    if(depth<=0) continue;
    let nx,nz;
    if(depth===p) {nx=bx*(along<0 ? -1 : 1);nz=bz*(along<0 ? -1 : 1);}
    else if(depth===q) {nx=-bz*(across<0 ? -1 : 1);nz=bx*(across<0 ? -1 : 1);}
    else if(depth===u) {nx=c*(lateral<0 ? -1 : 1);nz=s*(lateral<0 ? -1 : 1);}
    else {nx=-s*(longitudinal<0 ? -1 : 1);nz=c*(longitudinal<0 ? -1 : 1);}
    return {box,nx,nz};
  }
  return null;
}

export function canPark(x,z,yaw,obstacles) {
  return !contactAt(x,z,yaw,obstacles);
}

export function stepTruck(truck,input,dt,obstacles,loaded=false,onContact=null) {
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
    let hit=contactAt(x,z,yaw,obstacles);
    while(hit) {
      const normalSpeed=Math.max(0,(dx*hit.nx+dz*hit.nz)/h);
      impact=Math.max(impact,normalSpeed);
      if(normalSpeed>0) onContact?.(hit.box,normalSpeed,hit.nx,hit.nz);
      if(!hit.box.disabled) break;
      truck.speed*=.77;
      hit=contactAt(x,z,yaw,obstacles);
    }
    if(!hit) {
      truck.x=x; truck.z=z; truck.yaw=yaw;
    } else {
      // Keep the tangential component while brushing a wall. A head-on hit stops the truck.
      const push=dx*hit.nx+dz*hit.nz;
      const slideX=dx-push*hit.nx, slideZ=dz-push*hit.nz;
      if(canPark(x,z,truck.yaw,obstacles)) {truck.x=x;truck.z=z;}
      else if(Math.hypot(slideX,slideZ)>.3*Math.abs(dist) &&
              canPark(truck.x+slideX,truck.z+slideZ,truck.yaw,obstacles)) {
        truck.x+=slideX; truck.z+=slideZ;
      }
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
  return !obstacles.some(box=>{
    if(box.disabled) return false;
    const dx=x-box.x, dz=z-box.z;
    if(!box.yaw) return circleHits(dx,dz,box.w,box.d);
    const c=Math.cos(box.yaw), s=Math.sin(box.yaw);
    return circleHits(dx*c+dz*s,-dx*s+dz*c,box.w,box.d);
  });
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
