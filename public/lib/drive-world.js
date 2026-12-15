import { Shape, palette } from './models.js';
import { scenery } from './drive-scenery.js';
import { fleet, wheelOffsets, cargoOffset, joints } from './drive-fleet.js';
import { bounds, roadsX, roadsZ, waterline } from './drive-map.js';
import { rotation, transform, compose, tip } from './drive-pose.js';
import { makeFx } from './drive-fx.js';

const quarter=Math.PI/2;
const routeGold=[3,2.81,2.18];
const mint=[2.33,3,2.79];
const white=0xfaf3d6, yellow=0xffbd34, metal=0x253d57;
const unit=[1,1,1];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ease=n=>{const t=Math.max(0,Math.min(n,1));return t*t*(3-2*t);};

export const berths=[
  {x:-136,z:53,label:'1부두'},
  {x:-136,z:-26,label:'2부두'},
  {x:-136,z:157,label:'3부두'}
];
export const warehouses=[
  {x:-136,z:-131,label:'냉장 창고',yaw:0},
  {x:65,z:-130,label:'수출 창고',yaw:Math.PI},
  {x:170,z:74,label:'유통 센터',yaw:Math.PI},
  {x:16,z:130,label:'화물 터미널',yaw:quarter},
  {x:117,z:-76,label:'부품 창고',yaw:-quarter},
  {x:-38,z:76,label:'보세 창고',yaw:0}
];

function roadMesh() {
  const g=new Shape();
  const {left,right,top,bottom}=bounds;
  // One top surface avoids depth flicker when the camera tilts to follow a fall.
  g.block((left+right)*.5,-3,0,right-left,2.979,bottom-top,[-3,0,0]);
  g.tile(0,waterline,0,1800,1800,[-1,0,0]);
  for(const x of [left+.21,right-.21]) {
    g.block(x,0,0,.45,.095,bottom-top,metal);
    for(let z=top+1;z<bottom;z+=4)g.block(x,.005,z,.46,.10,2,yellow);
  }
  for(const z of [top+.21,bottom-.21]){
    g.block((left+right)*.5,0,z,right-left,.095,.45,metal);
    for(let x=left+1;x<right;x+=4)g.block(x,.005,z,2,.10,.46,yellow);
  }
  for(const vertical of [true,false]){
    const along=vertical ? roadsZ : roadsX;
    for(const axis of (vertical ? roadsX : roadsZ)) {
      function strip(side,start,width,length,color,y=.025) {
        if(vertical)g.tile(axis+side,y,start,width,length,color);
        else g.tile(start,y,axis+side,length,width,color);
      }
      strip(0,(along[0]+along.at(-1))/2,17,along.at(-1)-along[0]+17,[-2,0,0],vertical ? 0 : .003);
      for(let i=1;i<along.length;i++){
        const a=along[i-1]+9.3,b=along[i]-9.3;
        for(const sign of [-1,1]) {
          strip(sign*7.8,(a+b)*.5,.16,b-a,white);
          strip(sign*.14,(a+b)*.5,.105,b-a,yellow);
          const stop=sign>0 ? a+4 : b-4;
          strip(sign*3.92,stop,7.4,.34,white);
          for(let t=a+7;t<b-6;t+=7)strip(sign*4.1,t,.105,3.35,white);
        }
        if((i+Math.abs(axis))%2===0){
          for(let j=-9;j<=9;j++)strip(j*.78,a+1.5,.45,2.8,white);
        }
      }
    }
  }
  // Painted rail tracks at the ship-to-shore cranes.
  for(const x of [-146,-126]) {
    g.tile(x,.001,0,.32,409,0x576575);
    g.tile(x,.018,0,.125,409,0xa3b0b6);
  }
  for(const p of [...berths,...warehouses]) {
    for(const s of [-1,1])for(const t of [-1,1]) {
      g.tile(p.x+s*5,.047,p.z+t*6,.205,4.4,yellow);
      g.tile(p.x+s*3.9,.048,p.z+t*8.1,2.45,.22,yellow);
    }
  }
  return g;
}

function skyline(index) {
  const g=new Shape();
  let seed=712+index*912;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const facades=[0x4a8cb2,0x5c87a7,0xd8d4c2,0x779bad,0x8ebad0,0x407591];
  // Distant waterfront. Keep the city on level ground in front of the
  // foothills, including when the camera looks from the far ends of the pier.
  const coast=(i,r,y)=>[27+r*Math.cos(i*Math.PI/48),y,r*Math.sin(i*Math.PI/48)];
  for(let i=0;i<96;i++){
    g.quad(coast(i,333,-2),coast(i+1,333,-2),coast(i+1,333,1.4),coast(i,333,1.4),[0,.5,.5],0x667e8e);
    g.quad(coast(i,333,1.4),coast(i+1,333,1.4),coast(i+1,480,1.4),coast(i,480,1.4),[0,1,0],0x56968c);
  }
  for(let i=0;i<75;i++){
    const theta=2*Math.PI*i/75;
    const r=358+rand()*37;
    const x=27+r*Math.cos(theta),z=r*Math.sin(theta);
    const h=8+rand()**2*96*(index===1 ? .38 : 1);
    const w=13+rand()*18,d=13+rand()*19;
    g.block(x,-3,z,w,h,d,facades[~~(rand()*facades.length)]);
    for(let y=4;y<h-4;y+=5)g.block(x,y,z,w+.25,1.55,d+.25,0x497497);
    g.block(x,h-3,z,w*.67,2+rand()*6,d*.72,0x7998ad);
  }
  // Jagged layered mountains on the far shore.
  for(let k=0;k<2;k++){
    const ridge=[];
    for(let i=0;i<96;i++){
      const theta=i*Math.PI/48;
      const r=504+k*58+rand()*23;
      const h=(index===0?116:62)*(1+Math.sin(theta*6+index)*.39+rand()*.44);
      ridge.push([27+r*Math.cos(theta),h,r*Math.sin(theta)]);
    }
    for(let i=0;i<96;i++){
      const a=ridge[i],b=ridge[(i+1)%96];
      g.quad(coast(i,427+k*45,-5),coast(i+1,427+k*45,-5),b,a,[0,1,0],k?0x425c8d:0x245764);
    }
  }
  return g;
}

function lowDetailBox(color) {
  const g=new Shape();
  g.block(0,0,0,2.44,2.53,6.08,color);
  for(const s of [-1,1])g.block(s*1.22,1.68,.83,.03,.25,1.9,white);
  return g;
}

function spreader() {
  const g=new Shape();
  g.block(0,0,0,2.6,.24,6.13,metal);
  g.block(0,.24,0,2.42,.26,5.75,yellow);
  for(const s of [-1,1])for(const t of [-1,1]){
    g.block(s,0,t*2.69,.52,.67,.6,0xe37824);
  }
  return g;
}

function receivingBay() {
  const g=new Shape(), teal=0x0aa491;
  g.block(13.6,0,0,4.8,1.05,10.8,metal);
  g.block(13.6,1.05,0,4.8,.16,10.8,yellow);
  for(const side of [-1,1]){
    const z=side*4.46;
    g.block(13.6,1.21,z,1.15,11.4,1,teal);
    g.block(13.6,1.21,z,1.2,1.1,1.06,yellow);
    g.block(3,11.3,z,26,1,1.01,teal);
    g.block(3,12.3,z,26,.14,1.05,white);
    g.block(3,11.1,z,26,.2,.37,metal);
    for(let j=0;j<4;j++)g.block(13.6,2.39+j*.3,z,1.18,.12,1.02,metal);
    for(let i=0;i<8;i++)g.block(-9.35+i*.6,11.47,z,.34,.68,1.03,white);
  }
  for(const x of [-9,0,13.6])g.block(x,11.3,0,1,1,8.7,teal);
  g.block(13.6,12.4,0,4,1.2,8,metal);
  g.block(13.6,13.6,0,4.15,.23,8.15,teal);
  return g;
}

function destination(active) {
  const g=new Shape();
  const color=active?mint:routeGold;
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,b=(i+.84)*Math.PI/24;
    const at=(t,r)=>[r*Math.cos(t),0,r*Math.sin(t)];
    g.quad(at(a,7),at(b,7),at(b,7.38),at(a,7.38),[0,1,0],color);
    if(i%6===0)g.block(7.17*Math.cos(a),0,7.17*Math.sin(a),.17,.65,.17,color);
  }
  return g;
}

function chevron() {
  const g=new Shape();
  for(const s of [-1,1]){
    g.quad([0,0,-.84],[s*1.26,0,.26],[s*1.26,0,.9],[0,0,-.16],[0,1,0],routeGold);
  }
  return g;
}

function trussCord() {
  const g=new Shape();
  for(const s of [-1,1])for(const t of [-1,1])g.block(s,0,t*2.69,.057,1,.057,metal);
  return g;
}

function populate(index) {
  const props=[],obstacles=[],boxes=[];
  const add=(kind,x,z,yaw=0,w=0,d=0,h=10,scale=unit,dye=unit)=>{
    const collider=w?{kind,x,z,w,d,h}:null;
    props.push({kind,x,z,yaw,scale,dye,collider});
    if(collider) obstacles.push(collider);
  };
  const {left,right,top,bottom}=bounds;
  // Keep both doors and pedestrians on land even when the cab overhangs the quay.
  for(const x of [left-5,right+5])obstacles.push({x,z:0,w:10.7,d:454,h:.1,footOnly:true});
  for(const z of [top-5,bottom+5])obstacles.push({x:27,z,w:380,d:10.7,h:.1,footOnly:true});
  for(const spot of berths) {
    add('gantry',spot.x,spot.z);
    for(const dx of [-10,10])for(const dz of [-7,7])obstacles.push({x:spot.x+dx,z:spot.z+dz,w:2.95,d:3.89,h:23});
  }
  for(const p of warehouses){
    const [x,,z]=localOffset(p,[13.6,0,0]);
    const across=Math.abs(Math.sin(p.yaw))>.5;
    obstacles.push({x,z,w:across?10.8:4.8,d:across?4.8:10.8,h:13.8});
  }
  function stack(x,z,r,count,n){
    const cross=r===quarter;
    const layers=[];
    for(let i=0;i<count;i++)layers.push({x,z,y:2.55*i,r,c:(n+3*i+index)%5});
    boxes.push(...layers);
    obstacles.push({kind:'stack',x,z,w:cross?6.1:2.46,d:cross?2.46:6.1,h:count*2.55,layers});
  }
  function yard(x,z,n,w=7,d=4) {
    for(let col=0;col<w;col++)for(let row=0;row<d;row++){
      const cx=x+3.12*(col-(w-1)*.5),cz=z+6.44*(row-(d-1)*.5);
      const k=n+col*13+row*37;
      stack(cx,cz,0,1+((k*23+n*7+index*31)%3),k);
    }
  }
  const warehouse=(x,z,yaw=0)=>add('warehouse',x,z,yaw,yaw%Math.PI?26:42,yaw%Math.PI?42:26,11);
  const office=(x,z,yaw=0)=>add('depot',x,z,yaw,yaw%Math.PI?18:26,yaw%Math.PI?26:18,9);
  warehouse(-105,-131,quarter);
  yard(-65,-131,9);
  yard(-106,-44,18,7,4);yard(-69,-44,4,8,4);
  yard(-106,-5,3,8,3);yard(-67,-5,14,6,3);
  yard(-105,58,15);yard(-70,58,1,5,4);
  yard(-102.5,98,6,5,4);yard(-69,98,7,7,4);
  // Staging lanes beside the yards leave space for a truck to work either side.
  stack(-118,97,0,3,1);stack(-119,78,0,3,3);stack(-109,78,0,2,2);
  stack(-22,58,0,3,4);stack(81,-106,0,2,3);stack(152,103,quarter,3,2);
  yard(-101,163,7,10,3);add('tower',-62,164,0,11,11,28);
  warehouse(32,-130,-quarter);office(-11,-146,quarter);
  yard(-4,-105,5,8,3);
  warehouse(11,-43);office(10,1,Math.PI);
  warehouse(-4,76,quarter);yard(37,77,16,7,6);
  warehouse(16,166,Math.PI);
  warehouse(116,-121);
  yard(119,-32,15,13,5);
  add('tower',93,-3,0,11,11,28);office(139,-4,0);
  warehouse(136,74,-quarter);office(89,91,-quarter);
  office(117,166,Math.PI);
  for(const x of [-104,-20,51,122,177])office(x,-201,0);
  for(const z of [-150,-88,-24,69,146]) {
    add('tower',194,z,0,10,10,28);
    for(let j=0;j<4;j++)stack(191,z+11+j*3.1,quarter,(j%2)+1,12+j);
  }
  // Lane margins stay clear for tight turns and recovery.
  for(const x of roadsX)for(const z of [-160,-95,-54,1,39,110,181]) {
    add('lamp',x+11.6,z,Math.PI,.5,.5,8);
  }
  add('lamp',-124.4,92.3,Math.PI,.5,.5,8);
  for(const z of roadsZ)for(const x of [-119,-55,-22,48,82,154]) {
    add('barrier',x,z+10,0,2.5,.58,.9);
  }
  for(const x of [-25,52,78,157,182])for(let z=-166;z<195;z+=14){
    if(roadsZ.some(v=>Math.abs(z-v)<13))continue;
    if(obstacles.some(o=>Math.abs(o.x-x)<o.w/2+3 && Math.abs(o.z-z)<o.d/2+3))continue;
    add('tree',x,z,0,.58,.58,6,[1,.89+Math.abs(z%4)*.1,1]);
  }
  return {props,obstacles,boxes};
}

export function streetPlan(index) {
  return populate(index);
}

function localOffset(p,offset) {
  const [x,y,z]=offset;
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return [p.x+x*c-z*s,y,p.z+x*s+z*c];
}

export function harborWorld(renderer,index,plan) {
  const {mesh,put}=renderer;
  const prop=scenery(mesh,index);
  const trucks=fleet(mesh);
  const drawFx=makeFx(renderer);
  const ground=mesh(roadMesh().data,false);
  const city=mesh(skyline(index).data,false);
  const simple=palette.map(c=>mesh(lowDetailBox(c).data));
  const hook=mesh(spreader().data);
  const dock=mesh(receivingBay().data);
  const wires=mesh(trussCord().data);
  const rings=[mesh(destination(false).data,false),mesh(destination(true).data,false)];
  const guide=mesh(chevron().data,false);
  const lamp=new Shape();
  for(const s of [-1,1])lamp.block(s*.94,.49,4.709,.41,.16,.01,[3,2.13,2.04]);
  const brake=mesh(lamp.data,false);

  function drawPlayer(person,phase,stride) {
    const g=trucks.person;
    const bounce=(1-Math.cos(phase*2))*.024*stride;
    put(g.body,person.x,bounce,person.z,person.yaw);
    for(const [id,joint] of Object.entries(joints)){
      const [x,y,z]=localOffset(person,joint);
      const arm=id.startsWith('arm');
      const swing=(id.endsWith('L')?1:-1)*Math.sin(phase)*stride*(arm?-.47:.61);
      put(g[id],x,y+bounce,z,person.yaw,swing);
    }
  }

  function drawTruck(state) {
    const {truck,spin,braking,loaded,contract,transfer}=state;
    const {x,z,yaw}=truck;
    const sinking=state.water;
    const base=sinking?.height??0;
    const pose=sinking ? tip(sinking.dx,sinking.dz,sinking.angle,yaw) : rotation(yaw);
    put(trucks.truck,x,base,z,pose);
    for(const offset of wheelOffsets){
      const [a,b,c]=transform(pose,offset);
      const wheel=rotation(offset[2]<0 ? truck.steer*.43 : 0,-spin);
      put(trucks.wheel,x+a,base+b,z+c,compose(pose,wheel));
    }
    if(braking)put(brake,x,base,z,pose);
    const [a,b,c]=transform(pose,cargoOffset);
    const cx=x+a,cy=base+b,cz=z+c;
    if(transfer?.loading){
      const progress=transfer.elapsed/transfer.duration;
      const k=1-ease(progress);
      const high=cy+k*10.2;
      const drift=ease((k-.6)/.4)*(-10);
      put(trucks.cargo[contract.color],cx+drift,high,cz,yaw);
      put(hook,cx+drift,high+2.57,cz,yaw);
      put(wires,cx+drift,high+3.04,cz,yaw,0,[1,Math.max(.1,22.7-high-3.04),1]);
    } else if(transfer) {
      const p=contract.to,t=transfer.elapsed/transfer.duration;
      const [tx,,tz]=localOffset(p,[13.6,0,0]);
      const traverse=ease((t-.26)/.49),lower=ease((t-.75)/.25);
      const height=cy+(6.1-cy)*ease(t/.26)-(6.1-1.21)*lower;
      const hx=cx+(tx-cx)*traverse,hz=cz+(tz-cz)*traverse;
      const heading=yaw+.5*Math.atan2(Math.sin(2*(p.yaw-yaw)),Math.cos(2*(p.yaw-yaw)))*traverse;
      put(trucks.cargo[contract.color],hx,height,hz,heading);
      put(hook,hx,height+2.55,hz,heading);
      put(wires,hx,height+3,hz,heading,0,[1,8.4-height,1]);
    } else if(loaded)put(trucks.cargo[contract.color],cx,cy,cz,pose);
  }

  return function render(state,eye,aim,fov,route) {
    const {now,person,driving,phase,stride,truck,contract,loaded,traffic}=state;
    renderer.camera(eye,aim,fov);
    put(ground,0,0,0);
    put(city,0,0,0);
    put(prop.bridge,18,-1.42,-278);
    put(prop.ship,-181,-1.4+Math.sin(now*.94)*.08,7,0);
    put(prop.ship,240,-1.4,7+Math.sin(now*.021)*150,Math.PI);
    for(const p of plan.props){
      const pole=p.collider?.pole;
      if(pole){
        put(prop.stump,p.x,0,p.z);
        put(pole.landed?prop.darkPole:prop.pole,p.x,.38,p.z,tip(pole.dx,pole.dz,pole.angle,p.yaw));
      } else put(prop[p.kind],p.x,0,p.z,p.yaw,0,p.scale,p.dye);
    }
    for(const b of plan.boxes) {
      if(b.body?.hitbox.sunk)continue;
      const {x,z}=b.body?.hitbox??b;
      const near=(x-eye[0])**2+(z-eye[2])**2<(21+13*renderer.quality)**2;
      const model=near?trucks.cargo[b.c]:simple[b.c];
      if(!b.body)put(model,b.x,b.y,b.z,b.r);
      else {
        const {alongX,angle,cy}=b.body;
        const pose=tip(alongX?1:0,alongX?0:1,angle,b.r);
        put(model,x-1.275*pose[3],cy-1.275*pose[4],z-1.275*pose[5],pose);
      }
    }
    for(const p of berths){
      if(p===contract.from && state.transfer?.loading)continue;
      const x=p.x-9.5, h=14+.5*Math.sin(now+p.z);
      put(hook,x,h,p.z);put(wires,x,h+.35,p.z,0,[1,22.7-h-.35,1]);
    }
    for(const p of warehouses){
      put(dock,p.x,0,p.z,p.yaw);
      if(state.transfer && loaded && p===contract.to)continue;
      const [x,,z]=localOffset(p,[13.6,0,0]);
      put(hook,x,7.4,z,p.yaw);
      put(wires,x,7.84,z,p.yaw,0,[1,3.5,1]);
      if(state.delivered.has(p))put(trucks.cargo[state.delivered.get(p)],x,1.21,z,p.yaw);
    }
    for(const car of traffic)put(trucks.traffic[car.kind],car.x,0,car.z,car.yaw,0,unit,car.dye);
    if(!driving)drawPlayer(person,phase,stride);
    drawTruck(state);
    drawFx(state.fx);
    const goal=loaded?contract.to:contract.from;
    if(!state.transfer)put(rings[loaded?1:0],goal.x,.095,goal.z,now*.24);
    // Leave short, unambiguous arrows along the next stretch of road.
    if(driving && !state.transfer && !state.water && distance(truck,goal)>12){
      let length=0;
      for(let i=1;i<route.length && length<80;i++){
        const a=route[i-1],b=route[i],d=distance(a,b),yaw=Math.atan2(b.x-a.x,a.z-b.z);
        for(let j=4;j<d-1 && length+j<80;j+=10) {
          const x=a.x+(b.x-a.x)*j/d,z=a.z+(b.z-a.z)*j/d;
          if(Math.hypot(x-truck.x,z-truck.z)>6 && Math.hypot(x-goal.x,z-goal.z)>8)put(guide,x,.087,z,yaw);
        }
        length+=d;
      }
    }
    renderer.draw(now,state.water,state.wake);
  };
}
