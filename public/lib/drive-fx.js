import { Shape } from './models.js';

const tau=Math.PI*2;
const limit=144;
const counts={splash:64,foam:5,spark:29,glass:22,dust:20,clang:22};
const tints={
  spray:[[.74,1,1],[.26,.88,.94],[.93,.99,1]],
  ring:[[.84,.99,1]],spark:[[1,.86,.42],[1,.52,.12]],
  glass:[[.70,.90,1],[.94,.99,1]],metal:[[.35,.42,.48]],
  dust:[[.70,.65,.55],[.58,.59,.56]]
};

export function emitFx(list,kind,x,y,z,dx=0,dz=0,power=8) {
  if(!Object.hasOwn(counts,kind) || ![x,y,z,dx,dz,power].every(Number.isFinite))return;
  const force=Math.min(1,Math.max(0,power)/23);
  let seed=((x*8191+z*1711+y*307+power*97)|0)>>>0;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const wet=kind==='splash' || kind==='foam';
  const count=counts[kind];
  for(let i=0;i<count;i++){
    const angle=tau*(i+rand()*.9)/count, ax=Math.cos(angle),az=Math.sin(angle);
    const ring=wet && (i===0 || (kind==='splash' && i<=2));
    let form=kind,spread=0,speed=0,lift=0,size=0,time=0,gravity=12,aspect=1;
    if(ring){
      form='ring';size=kind==='foam'?.64:3.3+force*2.8;
      time=kind==='foam'?1:2.15;
    } else if(wet){
      form='spray';
      const k=kind==='foam'?.23:1;
      spread=k*(.7+rand()*1.6);speed=k*(2.2+rand()*4+force*2);
      lift=k*(3.4+rand()*5+force*2.8);size=k*(.065+rand()**2*.26);
      gravity=13;time=Math.max(.24,2*lift/gravity);aspect=1.15+rand()*1.7;
    } else if(kind==='dust'){
      form='dust';spread=rand()*1.4;speed=1+rand()*2.3;lift=.4+rand()*.8;
      size=.18+rand()*.35;time=.42+rand()*.48;gravity=.35;
    } else {
      form=kind==='glass'?'glass':i%6===5?'metal':'spark';
      speed=1.2+rand()*(3.7+force*4);lift=1.2+rand()*4.6;
      size=form==='spark'?.045+rand()*.044:.074+rand()*.078;
      aspect=form==='spark'?4+rand()*5:1+rand()*1.7;
      time=form==='spark'?.21+rand()*.36:.65+rand()*.6;
    }
    const shades=tints[form];
    const drift=wet?speed*.28:speed*.42;
    list.push({form,x:x+ax*spread,y:y+(ring?.06:.12),z:z+az*spread,
      vx:ax*speed+dx*drift,vy:lift,vz:az*speed+dz*drift,
      age:ring && i>0?-i*.19:0,time,gravity,size,aspect,spin:rand()*8-4,
      yaw:angle,tint:shades[Math.floor(rand()*shades.length)],floor:wet?y:.035});
  }
  if(list.length>limit)list.splice(0,list.length-limit);
}

export function stepFx(list,dt) {
  if(!(dt>0) || !Number.isFinite(dt))return;
  let kept=0;
  for(const p of list){
    const before=p.age;
    p.age+=dt;
    if(p.age>=p.time)continue;
    if(p.age>0 && p.form!=='ring'){
      const t=p.age-Math.max(0,before);
      p.x+=p.vx*t;p.z+=p.vz*t;
      p.y+=(p.vy-p.gravity*t*.5)*t;p.vy-=p.gravity*t;
      if(p.y<p.floor){
        if(p.form==='spray' || p.form==='spark')continue;
        p.y=p.floor;p.vy=Math.abs(p.vy)*.22;p.vx*=.6;p.vz*=.6;
      }
    }
    list[kept++]=p;
  }
  list.length=kept;
}

export function makeFx({mesh,put}) {
  const crystal=color=>{
    const shape=new Shape();
    for(let i=0;i<6;i++){
      const a=i*tau/6,b=(i+1)*tau/6;
      const u=[Math.cos(a)*.64,0,Math.sin(a)*.64],v=[Math.cos(b)*.64,0,Math.sin(b)*.64];
      for(const s of [-1,1]){
        const tip=[0,.85*s,0];
        shape.quad(u,v,tip,tip,[Math.cos((a+b)/2),s*.62,Math.sin((a+b)/2)],color);
      }
    }
    return mesh(shape.data,false);
  };
  const solid=crystal(0xffffff),bright=crystal([3,3,3]);
  const shape=new Shape();
  for(let i=0;i<48;i++){
    const a=i*tau/48,b=(i+(i%7===2?.22:.96))*tau/48;
    const pt=(t,r)=>[Math.cos(t)*r,0,Math.sin(t)*r];
    const inner=.94+.016*Math.sin(i*3);
    shape.quad(pt(a,inner),pt(b,inner),pt(b,1),pt(a,1),[0,1,0],[3,3,3]);
  }
  const ripple=mesh(shape.data,false);
  return list=>{
    for(const p of list){
      if(p.age<0)continue;
      const life=p.age/p.time;
      if(p.form==='ring'){
        // Large waves blend into the animated water shader. Only the tiny
        // bubbles use meshes in 3D. Both are drawn on the flat map.
        if(p.size>1)continue;
        const radius=p.size*(.24+1.05*Math.sqrt(life));
        const strength=1-life;
        put(ripple,p.x,p.y,p.z,p.yaw,0,[radius,1,radius*.89],
          [.11+.73*strength,.51+.47*strength,.66+.34*strength]);
        continue;
      }
      let r=p.size*Math.min(1,(1-life)*4);
      if(p.form==='dust')r*=.75+life*1.6;
      const streak=p.form==='spark' || p.form==='spray';
      const yaw=streak?Math.atan2(-p.vx,p.vz):p.yaw;
      const pitch=streak?Math.atan2(Math.hypot(p.vx,p.vz),p.vy):p.age*p.spin;
      put(p.form==='spark'?bright:solid,p.x,p.y,p.z,yaw,pitch,
        [r,r*p.aspect,r*(p.form==='glass'?.26:1)],p.tint);
    }
  };
}
