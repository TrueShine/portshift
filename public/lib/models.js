// Procedural models for the 3D terminal. Position units are relative to a box.
const colors = new Map();
function rgb(hex) {
  if (Array.isArray(hex)) return hex;
  if (!colors.has(hex)) colors.set(hex, [16,8,0].map(n => ((hex >> n) & 255) / 255));
  return colors.get(hex);
}

export const slot = i => [(i % 3 - 1)*4.55, i < 3 ? -1.97 : 1.97];
export const tall = 1.24;
export const palette = [0xf54e28,0x1678db,0x16b994,0xffb31b,0x9653d9];

export class Shape {
  data = [];
  quad(a,b,c,d,n,color) {
    const tint = rgb(color);
    for (const v of [a,b,c,a,c,d]) this.data.push(...v,...n,...tint);
  }

  // The reference point is at the center of the bottom face.
  block(x,y,z,w,h,d,color) {
    const l=x-w/2,r=x+w/2,f=z+d/2,t=y+h,k=z-d/2;
    const a=[l,y,f],b=[r,y,f],c=[r,t,f],s=[l,t,f];
    const e=[l,y,k],g=[r,y,k],i=[r,t,k],j=[l,t,k];
    this.quad(a,b,c,s,[0,0,1],color);
    this.quad(g,e,j,i,[0,0,-1],color);
    this.quad(b,g,i,c,[1,0,0],color);
    this.quad(e,a,s,j,[-1,0,0],color);
    this.quad(s,c,i,j,[0,1,0],color);
    this.quad(e,g,b,a,[0,-1,0],color);
  }

  tile(x,y,z,w,d,color) {
    const a=w/2,b=d/2;
    this.quad([x-a,y,z+b],[x+a,y,z+b],[x+a,y,z-b],[x-a,y,z-b],[0,1,0],color);
  }

  pipe(x,y,z,r,h,color,n=10) {
    for(let i=0;i<n;i++) {
      const a=i*Math.PI*2/n, b=(i+1)*Math.PI*2/n;
      const p=t=>[x+r*Math.cos(t),y,z+r*Math.sin(t)];
      const q=t=>[x+r*Math.cos(t),y+h,z+r*Math.sin(t)];
      this.quad(p(a),q(a),q(b),p(b),[Math.cos((a+b)/2),0,Math.sin((a+b)/2)],color);
      this.quad([x,y+h,z],q(a),q(b),[x,y+h,z],[0,1,0],color);
    }
  }
}

const ivory = 0xfffaf0, coal=0x20334a, yellow=0xffb20b;
const pale = 0xffe493;

// Distinct emblems appear on both long sides and the roof. They make color
// sorting possible without relying on hue alone.
function emblem(g, index, side) {
  const color = index===3 ? 0x552e18 : ivory;
  const face = side === 0 ? [0,1,0] : [0,0,side];
  const pt = (x,y) => side ? [side*x,tall/2+y,side*.753] : [x,tall+.002,-y];
  function bar(l,b,r,t) {
    g.quad(pt(l,b),pt(r,b),pt(r,t),pt(l,t),face,color);
  }
  if(index === 0) {
    for (const offset of [-.33,.06]) {
      g.quad(pt(offset-.09,-.27),pt(offset+.12,-.27),pt(offset+.37,.27),pt(offset+.16,.27),face,color);
    }
  } else if(index === 1) {
    for (const y of [-.24,-.04,.16]) bar(-.34,y,.34,y+.105);
  } else if(index === 2) {
    g.quad(pt(-.37,0),pt(0,.3),pt(.37,0),pt(0,-.3),face,color);
  } else if(index === 3) {
    bar(-.085,-.31,.085,.31); bar(-.32,-.085,.32,.085);
  } else {
    g.quad(pt(-.36,-.25),pt(.36,-.25),pt(0,.3),pt(0,.3),face,color);
  }
}

function container(index) {
  const g = new Shape();
  const paint=palette[index];
  const dark = rgb(paint).map(c=>c*.75);
  const shade = rgb(paint).map(c=>c*.88);
  g.block(0,.025,0,3.42,tall-.06,1.38,shade);
  for(let i=0; i<20; i++) {
    const x=-1.52+i*.16;
    for(const sign of [-1,1]) g.block(x,.09,sign*.702,.096,tall-.18,.064,paint);
    g.block(x,tall-.048,0,.1,.044,1.39,paint);
  }
  for(const sign of [-1,1]) {
    const z=sign*.70;
    for(const y of [0,tall-.09]) g.block(0,y,z,3.58,.09,.1,paint);
    for(const x of [-1.725,1.725]) {
      g.block(x,0,z,.115,tall,.105,paint);
      for(const y of [.034,tall-.067]) g.block(x,y,z+sign*.056,.06,.037,.012,coal);
    }
    const x=sign*1.729;
    for (const dz of [-.335,.335]) {
      g.block(x,.045,dz,.088,tall-.09,.65,dark);
      g.block(x+sign*.03,.09,dz,.052,tall-.18,.59,paint);
      for(const d of [-.16,.16]) {
        g.block(x+sign*.078,.075,dz+d,.035,tall-.15,.045,0xdbd9cb);
        g.block(x+sign*.091,.34,dz+d,.03,.044,.13,coal);
      }
    }
    for(const y of [.77,.85,.93]) g.block(sign*1.18,y,z+sign*.049,.48,.038,.012,ivory);
    g.block(sign*1.32,.19,z+sign*.049,.19,.14,.014,0xffdf75);
    emblem(g,index,sign);
  }
  emblem(g,index,0);
  return g;
}

function hoist() {
  const g = new Shape();
  g.block(0,0,0,3.65,.1,1.52,coal);
  g.block(0,.10,0,3.57,.20,1.42,yellow);
  for(const s of [-1,1]) {
    g.block(0,.11,s*.724,3.3,.18,.02,coal);
    for(let i=0;i<13;i++) {
      const x=-1.6+i*.244;
      const z=.74*s;
      g.quad([x,.11,z],[x+.115,.11,z],[x+.23,.29,z],[x+.115,.29,z],[0,0,s],0xffc117);
    }
    g.block(s*1.6,.28,0,.33,.14,1.36,0xea8412);
    g.block(0,.31,s*.5,2.83,.065,.12,0xffe179);
    for (const t of [-1,1]) {
      g.block(s*1.48,.31,t*.52,.27,.25,.26,coal);
      g.block(s*1.48,.52,t*.52,.055,30,.055,0x313948);
      g.block(s*1.65,.42,t*.52,.095,.09,.17,ivory);
    }
  }
  g.block(0,.29,0,1.52,.16,.64,0xed8617);
  for(let i=-3;i<4;i++) g.block(i*.14,.45,0,.075,.026,.35,coal);
  return g;
}

function bollard(g,x,z) {
  g.block(x,.025,z,.46,.07,.42,coal);
  g.pipe(x,.095,z,.13,.24,yellow);
  g.pipe(x,.335,z,.18,.075,coal);
}

function dock() {
  const g = new Shape();
  g.block(0,-1.25,0,15.9,1.18,10.66,0x465b71);
  g.block(0,-.32,0,16,.29,10.8,0xadb6bd);
  for(let i=-3;i<=3;i++) for(let j=-2;j<=2;j++) {
    g.block(i*2.28,-.06,j*2.15,2.265,.06,2.135,[0x9fabb1,0xb2b8b6,0xaab1ae][(i+j+6)%3]);
  }
  for (let i=0;i<6;i++) {
    const [x,z]=slot(i);
    g.block(x,0,z,4.0,.035,2.10,0x475970);
    g.block(x,.035,z,3.82,.04,1.93,0x647381);
    for(const s of [-1,1]) {
      g.block(x,.074,z+s*.92,3.85,.012,.046,0xd9e6e6);
      for(const side of [-1,1]) {
        g.block(x+s*1.68,.07,z+side*.90,.47,.085,.115,0xffbf2e);
        g.block(x+s*1.88,.07,z+side*.76,.095,.085,.38,0xffbf2e);
      }
    }
    // Broken center markings on empty slots.
    for(let k=-2;k<=2;k++) g.tile(x+k*.56,.079,z,.33,.047,0xe8eeec);
  }
  for(const s of [-1,1]) {
    g.block(s*7.25,0,0,.35,.035,10.65,0x415166);
    g.block(s*7.25,.035,0,.095,.06,10.65,0xd2dbe1);
    for(let j=-8;j<=8;j++) {
      g.block(s*7.25,.038,j*.63,.28,.018,.08,0x192b41);
      g.block(s*6.88,.01,j*.63,.07,.03,.37,ivory);
    }
    g.block(0,0,s*4.93,15.95,.08,.47,coal);
    for(let i=-15;i<=15;i++) {
      const x=i*.51;
      g.quad([x-.22,.085,s*4.73],[x,.085,s*4.73],[x+.22,.085,s*5.13],[x,.085,s*5.13],[0,1,0],yellow);
    }
    for (let i=-3;i<=3;i++) {
      const x=i*2.4;
      g.block(x,-1.15,s*5.47,.47,1.04,.29,0x1d3041);
      g.block(x,-.39,s*5.49,.48,.09,.30,0x425060);
      if(i%2 === 0) bollard(g,x,s*4.4);
    }
    for(let j=-1;j<=1;j++) {
      g.block(s*8.05,-1.1,j*3.7,.31,.92,.48,coal);
      bollard(g,s*7.72,j*3.7);
    }
    g.tile(0,.009,s*3.96,12.9,.047,pale);
    for(let x=-6;x<7;x++) g.tile(x,.009,s*.12,.52,.036,ivory);
  }
  return g;
}

function ring(color) {
  const g=new Shape();
  const c=rgb(color).map(v=>v+2);
  for (const s of [-1,1]) {
    g.block(0,0,s*.989,3.97,.044,.09,c);
    g.block(s*1.95,0,0,.085,.044,1.95,c);
  }
  return g;
}

function tug(paint) {
  const g=new Shape();
  g.block(0,0,0,3.9,.44,1.68,0x102c48);
  g.block(0,.4,0,3.86,.19,1.66,paint);
  g.block(0,.57,0,3.68,.1,1.53,0x6b8798);
  g.block(-.42,.65,0,1.32,.48,1.13,ivory);
  g.block(-.46,1.1,0,1.25,.4,1,0x0b5172);
  for (const x of [-1.04,-.66,-.25,.12]) g.block(x,1.1,0,.05,.41,1.03,ivory);
  g.block(-.46,1.5,0,1.46,.09,1.18,ivory);
  g.pipe(.65,.62,0,.24,.99,coal);
  g.pipe(.65,1.15,0,.252,.24,paint);
  g.pipe(-.24,1.59,0,.043,.92,ivory);
  g.block(-.24,2.22,0,.65,.075,.08,ivory);
  g.pipe(-.24,2.5,0,.066,.096,yellow);
  for(const side of [-1,1]) for(let i=-2;i<=2;i++) {
    g.pipe(i*.81,.28,side*.82,.16,.21,coal);
    g.pipe(i*.81,.64,side*.68,.025,.30,ivory,6);
    g.block(0,.93,side*.68,3.3,.038,.04,ivory);
  }
  return g;
}

function harbor(index) {
  const g=new Shape();
  // A neighboring terminal, separated by a shipping lane.
  g.block(-2,-1.3,-17,44,1.1,12,0x577189);
  g.block(-2,-.2,-17,44,.22,12,0xc5cac5);
  for (let k=-10;k<=10;k++) {
    g.block(k*2,-.98,-10.93,.32,1.2,.18,coal);
    if (k%2) bollard(g,k*2,-11.6);
  }
  for (let row=0;row<3;row++) for (let i=-5;i<6;i++) {
    const levels=1+Math.floor(1.5+1.4*Math.sin(i*7.85+index+row*12.35));
    const x=i*3.65, z=-12.9-row*1.8;
    for(let k=0;k<levels;k++) {
      const base=palette[(k+index+row+Math.abs(i))%5];
      const color=rgb(base).map((n,j)=>n*.63+[.14,.19,.25][j]);
      g.block(x,k*tall,z,3.57,tall-.035,1.5,color);
      for (let l=-5;l<=5;l++) g.block(x+l*.29,k*tall+.07,z+.75,.12,tall-.175,.05,color);
    }
  }
  for (const side of [-1,1]) {
    g.block(15*side,-1.18,2,3,.94,22,0x5c778d);
    g.block(15*side,-.24,2,3.12,.24,22,0xc3cbc9);
    for (let j=-2;j<4;j++) {
      const z=j*3.48;
      g.block(13.41*side,-.8,z,.28,.84,.46,coal);
      bollard(g,13.84*side,z);
      g.block(15.6*side,0,z,.9,.32,2.97,0xe4a449);
      g.block(15.6*side,.3,z,.81,.06,2.78,coal);
    }
  }
  return g;
}

export function models(engine,index) {
  const make = shape => engine.mesh(shape.data);
  const sea=new Shape();
  sea.tile(0,-.94,0,180,180,[-1,0,0]);
  const buoy=new Shape();
  buoy.pipe(0,0,0,.29,.28,0xf15434);
  buoy.pipe(0,.27,0,.19,.3,ivory);
  buoy.pipe(0,.57,0,.11,.38,0xf15434);
  buoy.pipe(0,.95,0,.069,.15,pale);
  return {
    sea:make(sea), wharf:make(dock()), port:make(harbor(index)),
    buoy:make(buoy), tug:make(tug(palette[index%5])),
    hook:make(hoist()), boxes:palette.map((_,i)=>make(container(i))),
    selected:make(ring(0xffdd22)), legal:make(ring(0x70ffd4)), focus:make(ring(0xeaffff)),
  };
}
