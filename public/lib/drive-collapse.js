// A stack tumbles in the vertical plane of its struck face. Solve the actual
// corners there so a box can come to rest on its side or against another row.
// Depth separates the parallel rows. Only disturbed stacks run the solver.
import { canPark } from './drive-sim.js';
import { emitFx } from './drive-fx.js';
import { bounds,waterline } from './drive-map.js';

const halfHeight=1.275;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const step=1/100;
const gravityStep=9.81*step;
const axes=b=>[[b.c,-b.s,b.hw],[b.s,b.c,b.hh]];

function extent(b) {
  b.c=Math.cos(b.angle);b.s=Math.sin(b.angle);
  b.rx=Math.abs(b.c)*b.hw+Math.abs(b.s)*b.hh;
  b.ry=Math.abs(b.s)*b.hw+Math.abs(b.c)*b.hh;
}

function fixed(box,alongX) {
  const base=box.bottom||0,hh=(box.h-base)*.5;
  return {u:alongX?box.x:box.z,cy:base+hh,hw:(alongX?box.w:box.d)*.5,hh,
    c:1,s:0,du:0,dy:0,omega:0,invI:0};
}

// Impulses are applied in pairs at the two ends of a clipped contact edge.
// Positive angular velocity carries the top of the box toward increasing u.
function addContact(out,a,b,x,y,nx,ny,depth) {
  const ax=x-a.u,ay=y-a.cy,bx=b?x-b.u:0,by=b?y-b.cy:0;
  const an=ay*nx-ax*ny,bn=by*nx-bx*ny;
  const at=-ay*ny-ax*nx,bt=-by*ny-bx*nx;
  const m=b?.invI?2:1;
  const i=b?.invI||0;
  const closing=(a.du-(b?.du||0))*nx+(a.dy-(b?.dy||0))*ny+an*a.omega-bn*(b?.omega||0);
  const target=Math.min(2.2,Math.max(0,depth-.006)*16)+(closing< -1.7?-.14*closing:0);
  out.push({a,b,nx,ny,an,bn,at,bt,normal:0,friction:0,target,
    massN:1/(m+an*an*a.invI+bn*bn*i),massT:1/(m+at*at*a.invI+bt*bt*i)});
  return -closing;
}

function pair(out,a,b) {
  const aa=axes(a),bb=axes(b);
  let best=Infinity,ref,inc,nx,ny,half,side;
  for(const fromA of [true,false]){
    const p=fromA?a:b,q=fromA?b:a;
    const basis=fromA?aa:bb,other=fromA?bb:aa;
    for(let i=0;i<2;i++){
      const [x,y,r]=basis[i];
      const sep=x*(q.u-p.u)+y*(q.cy-p.cy);
      let overlap=r-Math.abs(sep);
      for(const [u,v,h] of other)overlap+=Math.abs(x*u+y*v)*h;
      if(overlap<=0)return 0;
      if(overlap<best){
        best=overlap;ref=p;inc=q;
        nx=sep<0?-x:x;ny=sep<0?-y:y;
        half=r;side=basis[1-i][2];
      }
    }
  }
  // Choose the incident face most opposed to the reference normal.
  const other=inc===b?bb:aa;
  const dot=axis=>axis[0]*nx+axis[1]*ny;
  const i=Math.abs(dot(other[0]))>Math.abs(dot(other[1]))?0:1;
  const [x,y,r]=other[i],[tx,ty,span]=other[1-i];
  const s=dot(other[i])>0?-r:r;
  const cx=inc.u+x*s,cy=inc.cy+y*s;
  const offset=-(cx-ref.u)*ny+(cy-ref.cy)*nx;
  const scale=-tx*ny+ty*nx;
  const p=(-side-offset)/scale,q=(side-offset)/scale;
  const lo=Math.max(-span,Math.min(p,q)),hi=Math.min(span,Math.max(p,q));
  if(lo>hi)return 0;
  let impact=0;
  for(const t of [lo,hi]){
    const px=cx+tx*t,py=cy+ty*t;
    const depth=half-(px-ref.u)*nx-(py-ref.cy)*ny;
    if(depth>=0)impact=Math.max(impact,addContact(out,a,b,px,py,ref===a?-nx:nx,ref===a?-ny:ny,depth));
  }
  return impact;
}

function solve(c) {
  const {a,b,nx,ny,an,bn,at,bt}=c;
  const dx=a.du-(b?.du||0),dy=a.dy-(b?.dy||0),spin=b?.omega||0;
  const normal=Math.max(0,c.normal+(c.target-dx*nx-dy*ny-an*a.omega+bn*spin)*c.massN);
  const friction=clamp(c.friction+(dx*ny-dy*nx-at*a.omega+bt*spin)*c.massT,-.42*normal,.42*normal);
  const n=normal-c.normal,t=friction-c.friction;
  c.normal=normal;c.friction=friction;
  const x=n*nx-t*ny,y=n*ny+t*nx;
  a.du+=x;a.dy+=y;a.omega+=(an*n+at*t)*a.invI;
  if(b?.invI){b.du-=x;b.dy-=y;b.omega-=(bn*n+bt*t)*b.invI;}
}

export function collapsing(state,obstacles,notify) {
  const {plan,truck}=state;
  const bodies=new Map(),awake=new Set();
  let remaining=0,lastLand=-10,lastSplash=-10;
  function wake(b) {
    b.quiet=0;b.sleeping=false;b.rest=null;
    if(awake.has(b))return;
    awake.add(b);
    // Wake any load resting on this support before it can slide out.
    const a=b.hitbox;
    for(const other of bodies.values()){
      const c=other.hitbox;
      if(other.sleeping && c.h>a.h && c.bottom<=a.h+.09 &&
        Math.abs(a.x-c.x)<(a.w+c.w)*.5 && Math.abs(a.z-c.z)<(a.d+c.d)*.5)wake(other);
    }
  }

  function release(stack,alongX,speed) {
    stack.disabled=true;
    const hw=(alongX?stack.w:stack.d)*.5;
    const kick=Math.sign(speed)*Math.min(1.75,.74+Math.abs(speed)*.058);
    for(const [i,layer] of stack.layers.entries()){
      const hitbox={x:layer.x,z:layer.z,w:stack.w,d:stack.d,h:layer.y+2*halfHeight,
        bottom:layer.y,kind:'freight',disabled:layer.y>3.7,sea:false,sunk:false};
      const body={alongX,hitbox,u:alongX?layer.x:layer.z,cy:layer.y+halfHeight,
        hw,hwDepth:(alongX?stack.d:stack.w)*.5,hh:halfHeight,invI:3/(hw*hw+halfHeight*halfHeight),angle:0,
        du:speed*.115+kick*(.72+i*2.7),dy:Math.abs(kick)*(.66+i*.23),omega:kick*(.78+.22*i),
        c:1,s:0,rx:hw,ry:halfHeight,quiet:0,lastHit:state.now,sleeping:false};
      layer.body=body;
      bodies.set(hitbox,body);
      plan.obstacles.push(hitbox);
      obstacles.push(hitbox);
      wake(body);
    }
  }

  function strike(box,speed,dx,dz) {
    if(speed<5 || (box.kind!=='stack' && box.kind!=='freight'))return false;
    const alongX=Math.abs(dx)>Math.abs(dz);
    if(box.kind==='stack') {
      release(box,alongX,speed*Math.sign(alongX?dx:dz));
    } else {
      const b=bodies.get(box);
      const force=(b.alongX?dx:dz)*speed;
      if(state.now-b.lastHit<.36 || Math.abs(force)<2.5)return false;
      b.lastHit=state.now;
      b.du+=force*.43;b.omega+=force*.07;
      wake(b);
    }
    const x=clamp(truck.x,box.x-box.w/2,box.x+box.w/2);
    const z=clamp(truck.z,box.z-box.d/2,box.z+box.d/2);
    emitFx(state.fx,'clang',x,1.26,z,-dx,-dz,speed);
    notify('container-hit');
    return true;
  }

  function project(b) {
    const box=b.hitbox;
    box.w=2*(b.alongX?b.rx:b.hwDepth);
    box.d=2*(b.alongX?b.hwDepth:b.rx);
    const axis=b.alongX?'x':'z';
    box[axis]=b.u;
    box.h=b.cy+b.ry;box.bottom=b.cy-b.ry;
    box.disabled=box.sea || box.bottom>(state.loaded?3.84:3.4);
    if(!box.disabled && !canPark(truck.x,truck.z,truck.yaw,[box])) {
      // A leaning box can grow into the truck between two driving steps.
      // Stop its near face at the cab instead of trapping the player inside.
      const dir=Math.sign(b.u-truck[axis])||1;
      let lo=0,hi=10;
      for(let i=0;i<12;i++){
        const mid=(lo+hi)*.5;
        box[axis]=b.u+dir*mid;
        if(canPark(truck.x,truck.z,truck.yaw,[box]))hi=mid;else lo=mid;
      }
      b.u+=dir*hi;
      box[axis]=b.u;
      if(dir*b.du<0)b.du*=-.15;
    }
  }

  function floatOff(b) {
    const box=b.hitbox;
    const low=b.alongX?bounds.left:bounds.top,high=b.alongX?bounds.right:bounds.bottom;
    if(!box.sea && b.u>=low && b.u<=high)return false;
    if(!box.sea){
      box.sea=true;
      const sign=b.u<low?-1:1;
      b.du=sign*Math.max(2*b.hw,Math.abs(b.du));
      b.omega+=sign*.68;
    }
    if(b.cy-b.ry<=waterline){
      if(!b.wet){
        b.wet=true;
        const speed=Math.hypot(b.du,b.dy);
        const dir=Math.sign(b.du);
        emitFx(state.fx,'splash',box.x,waterline,box.z,b.alongX?dir:0,b.alongX?0:dir,speed);
        state.wake={x:box.x,z:box.z,at:state.now,speed};
        if(state.now-lastSplash>.38){lastSplash=state.now;notify('splash');}
      }
      b.du*=.97;b.omega*=.978;b.dy+=(-1.96-b.dy)*.083;
    }
    if(b.cy+b.ry<waterline-.02){box.sunk=true;awake.delete(b);}
    return true;
  }

  function advance(){
    const contacts=[],chain=new Map();
    let loud=0,source=null;
    for(const b of awake){
      b.du*=.998;b.dy-=gravityStep;b.omega*=.996;
      b.u+=b.du*step;b.cy+=b.dy*step;b.angle+=b.omega*step;
      extent(b);
    }
    const seen=new Set();
    for(const b of awake){
      seen.add(b);
      if(floatOff(b))continue;
      let hit=0;
      if(b.cy-b.ry<.002)for(const u of [-b.hw,b.hw])for(const y of [-b.hh,b.hh]){
        const py=b.cy-u*b.s+y*b.c;
        if(py<.002)hit=Math.max(hit,addContact(contacts,b,null,b.u+u*b.c+y*b.s,py,0,1,-py));
      }
      const axis=b.alongX?'x':'z',side=b.alongX?'z':'x';
      const width=b.alongX?'w':'d',depth=b.alongX?'d':'w';
      for(const box of plan.obstacles){
        if(box===b.hitbox || box.footOnly || box.sea || (box.disabled && box.kind!=='freight'))continue;
        if(Math.abs(box[side]-b.hitbox[side])>=b.hwDepth+box[depth]*.5)continue;
        if(Math.abs(box[axis]-b.u)>box[width]*.5+b.rx+.35 || box.h+.35<b.cy-b.ry)continue;
        const body=bodies.get(box);
        if(body && seen.has(body) && body.alongX===b.alongX)continue;
        const other=body && body.alongX===b.alongX?body:fixed(box,b.alongX);
        const obstacle=other.sleeping?{...other,invI:0}:other;
        const impact=pair(contacts,b,obstacle);
        hit=Math.max(hit,impact);
        if(impact>2.55 && !box.disabled && box.kind==='stack' && awake.size<18){
          chain.set(box,{alongX:b.alongX,speed:Math.sign(other.u-b.u)*Math.min(8,impact*.79)});
        } else if(body && !awake.has(body) && impact>1.1)wake(body);
      }
      if(hit>loud){loud=hit;source=b;}
    }
    for(let i=0;i<10;i++)for(const c of contacts)solve(c);
    for(const b of awake){
      project(b);
      // Small corrective impulses cancel at rest. Sleep only after the
      // entire profile has stayed within four centimetres of one pose.
      const p=b.rest;
      if(!p || Math.abs(b.u-p.u)+Math.abs(b.cy-p.cy)+(b.hw+b.hh)*Math.abs(b.angle-p.angle)>.04){
        b.rest={u:b.u,cy:b.cy,angle:b.angle};
        b.quiet=0;
      }else b.quiet+=step;
      if(b.quiet>.65) {
        b.du=b.dy=b.omega=0;
        b.sleeping=true;
        awake.delete(b);
      }
    }
    for(const [box,kick] of chain) {
      if(awake.size>=18)break;
      release(box,kick.alongX,kick.speed);
    }
    if(loud>2.4 && state.now-lastLand>.19){
      const {x,z,bottom}=source.hitbox;
      const dir=Math.sign(source.du);
      emitFx(state.fx,'dust',x,Math.max(.04,bottom),z,source.alongX?dir:0,source.alongX?0:dir,loud);
      notify('container-land');
      state.shock=Math.max(state.shock,Math.min(.58,loud*.047));
      lastLand=state.now;
    }
  }

  function update(dt){
    if(!awake.size)return;
    remaining+=dt;
    while(remaining>=step){advance();remaining-=step;}
  }
  return {strike,update};
}
