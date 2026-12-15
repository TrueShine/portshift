import { Shape, palette } from './models.js';

const rubber=0x182532, steel=0x536674, alloy=0xc5d6da, cream=0xfff3cd;
const orange=0xf67522, gold=0xffb929, glass=0x184762, blueGlass=0x4987a2;

export const wheelOffsets=[-3.24,2.02,3.52].flatMap(z=>[-1.02,1.02].map(x=>[x,.53,z]));
export const cargoOffset=[0,1.29,1.53];
export const joints={armL:[-.238,1.39,0],armR:[.238,1.39,0],legL:[-.103,.85,0],legR:[.103,.85,0]};

// Connect two horizontal octagons. Clipped corners catch the sunlight as a vehicle turns.
function shell(g, bottom, top, color) {
  function ring([x,y,z,w,d,cut]) {
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2;
    return [[l+cut,y,a],[r-cut,y,a],[r,y,a+cut],[r,y,b-cut],
      [r-cut,y,b],[l+cut,y,b],[l,y,b-cut],[l,y,a+cut]];
  }
  const low=ring(bottom),high=ring(top);
  for(let i=0;i<8;i++) {
    const j=(i+1)%8,dx=low[j][0]-low[i][0],dz=low[j][2]-low[i][2];
    const dy=top[1]-bottom[1], sx=high[i][0]-low[i][0],sz=high[i][2]-low[i][2];
    const n=[dz*dy,dx*sz-dz*sx,-dx*dy], length=Math.hypot(...n);
    g.quad(low[i],high[i],high[j],low[j],n.map(k=>k/length),color);
    const center=top.slice(0,3);
    g.quad(center,high[j],high[i],center,[0,1,0],color);
  }
}

function axleDisc(g,x,y,z,radius,width,color,sides=16) {
  for(let i=0;i<sides;i++) {
    const a=i*2*Math.PI/sides,b=(i+1)*2*Math.PI/sides;
    const at=(end,t)=>[x+end*width/2,y+radius*Math.cos(t),z+radius*Math.sin(t)];
    g.quad(at(-1,a),at(-1,b),at(1,b),at(1,a),[0,Math.cos((a+b)/2),Math.sin((a+b)/2)],color);
    for(const end of [-1,1]) {
      const center=[x+end*width/2,y,z];
      g.quad(center,at(end,end>0?a:b),at(end,end>0?b:a),center,[end,0,0],color);
    }
  }
}

function truckWheel() {
  const g=new Shape();
  axleDisc(g,0,0,0,.53,.36,rubber,20);
  axleDisc(g,0,0,0,.38,.375,0x273749,20);
  axleDisc(g,0,0,0,.298,.387,alloy);
  axleDisc(g,0,0,0,.175,.402,steel);
  axleDisc(g,0,0,0,.095,.426,0xa3b4b8,10);
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    for(const side of [-1,1]) axleDisc(g,.196*side,.232*Math.cos(a),.232*Math.sin(a),.033,.012,rubber,6);
  }
  return g;
}

function tractor() {
  const g=new Shape();
  for(const side of [-1,1]) {
    g.block(side*.56,.54,.25,.17,.4,8.6,rubber);
    g.block(side*1.13,.98,1.48,.16,.29,6.23,steel);
    for(let i=0;i<12;i++) g.block(side*1.22,1.11,-1.36+i*.51,.014,.08,.43,i%2?cream:orange);
    for(const z of [-1.48,4.53]) g.block(side*1.11,1.22,z,.23,.07,.22,gold);
    g.block(side*.92,.40,-.65,.44,.52,1.20,alloy);
    for(const z of [-1.09,-.22]) g.block(side*.92,.39,z,.46,.54,.085,steel);
    g.block(side*1.04,.76,2.80,.35,.2,2.95,rubber);
    g.block(side*1.04,.22,4.12,.42,.64,.065,rubber);
  }
  for(let i=0;i<10;i++) g.block(0,.96,-1.46+i*.66,2.28,.16,.13,steel);
  g.block(0,1.14,1.5,2.13,.13,6.03,0x526570);
  for(let i=0;i<5;i++) {
    const x=(i-2)*.382;
    g.tile(x,1.273,1.5,.359,5.98,[0x896f55,0x9c8062,0x94795b][i%3]);
  }
  for(let i=0;i<6;i++) {
    const z=-1.29+i*1.11;
    g.tile(0,1.278,z,2.11,.094,alloy);
    for(const s of [-1,1]) g.tile(s*.91,1.28,z,.055,.052,rubber);
  }
  for(const s of [-1,1]){
    g.block(s*1.02,.18,4.18,.46,.73,.088,0x253340);
    for(const y of [.25,.32,.39]) g.block(s*1.02,y,4.228,.41,.019,.012,steel);
    g.block(s*.68,.64,4.51,.10,.51,.11,steel);
  }
  g.block(0,.47,4.56,2.45,.29,.17,alloy);
  g.block(0,.51,4.651,.48,.16,.02,cream);
  for(const s of [-1,1]) {
    g.block(s*.87,.55,4.656,.45,.14,.018,0xad221e);
    g.block(s*1.03,.55,4.67,.1,.14,.016,gold);
    g.block(s*.73,.56,4.666,.105,.107,.016,cream);
    g.block(s*.87,.643,4.667,.17,.035,.016,0xff7350);
    for(const y of [.51,.59])g.block(s*.34,y,4.651,.15,.029,.017,steel);
  }
  shell(g,[0,1.04,-3.16,2.29,2.91,.14],[0,2.13,-3.16,2.38,2.94,.13],orange);
  shell(g,[0,2.13,-3.16,2.38,2.94,.13],[0,2.24,-3.16,2.37,2.92,.13],gold);
  shell(g,[0,2.24,-3.16,2.35,2.90,.13],[0,2.99,-3.05,2.18,2.61,.18],glass);
  shell(g,[0,2.99,-3.06,2.27,2.77,.16],[0,3.12,-3.06,2.19,2.68,.18],gold);
  shell(g,[0,3.12,-2.86,2.02,2.18,.2],[0,3.40,-2.49,1.87,1.44,.2],orange);
  g.block(0,2.95,-4.43,2.07,.075,.16,0x343e48);
  g.block(0,2.27,-1.735,2.01,.71,.105,orange);
  g.block(0,2.46,-1.674,1.05,.36,.025,glass);
  // The rear face is the driver's most frequent view. Brake lines, stamped
  // louvers and a painted chevron give it a recognizable silhouette at speed.
  g.block(0,1.19,-1.655,1.89,.75,.08,0xdf5d20);
  g.block(0,1.80,-1.605,1.68,.075,.018,gold);
  for(let row=0;row<5;row++)g.block(-.43,1.30+row*.084,-1.605,.58,.035,.035,0x623e31);
  g.block(.47,1.27,-1.607,.53,.35,.026,steel);
  for(const [index,color] of [0xe65138,0xffc338,0x334357].entries()){
    const x=.315+index*.15;
    g.pipe(x,1.235,-1.53,.049,.14,color,8);
    g.block(x,1.01,-1.535,.033,.24,.033,rubber);
  }
  for(const s of [-1,1]) {
    const sidePanel=(points,color)=>g.quad(...points.map(([z,y])=>
      [s*(1.168+(y-1.25)*.046),y,z]),[s,0,0],color);
    sidePanel([[-4.36,1.41],[-3.38,1.41],[-2.55,1.87],[-3.51,1.87]],cream);
    sidePanel([[-3.20,1.41],[-2.90,1.41],[-2.07,1.87],[-2.38,1.87]],gold);
    g.block(s*1.12,2.24,-2.08,.16,.75,.145,gold);
    g.block(s*1.145,2.21,-3.15,.115,.79,.105,orange);
    g.block(s*1.1,2.43,-4.35,.14,.11,.58,steel);
    g.block(s*1.224,2.24,-4.31,.11,.40,.19,rubber);
    g.block(s*1.224,2.27,-4.21,.08,.30,.018,blueGlass);
    g.block(s*1.194,1.99,-2.28,.025,.06,.27,rubber);
    g.block(s*1.16,.64,-2.10,.195,.12,.63,steel);
    g.block(s*1.16,.86,-2.10,.195,.10,.61,alloy);
    for(let t=0;t<6;t++)g.tile(s*1.17,.965,-2.34+t*.093,.14,.031,steel);
    g.block(s*.87,1.26,-4.635,.39,.2,.03,cream);
    g.block(s*1.08,1.26,-4.627,.10,.20,.035,gold);
    for(let k=0;k<3;k++) g.block(s*.68+k*.12,3.055,-4.387,.075,.045,.06,cream);
  }
  g.block(0,.78,-4.48,2.35,.32,.38,steel);
  for(let i=0;i<4;i++) g.block(0,1.14+i*.13,-4.636,1.23,.066,.03,rubber);
  g.block(0,.84,-4.677,.48,.16,.02,cream);
  return g;
}

function freight(index) {
  const g=new Shape(), c=palette[index], dark=0x43525c;
  g.block(0,.04,0,2.35,2.47,6.00,c);
  for(let i=-6;i<=6;i++) g.block(i*.172,.14,-3.006,.081,2.25,.048,c);
  for(const y of [.044,2.43])g.block(0,y,-3.003,2.4,.082,.055,c);
  g.block(-.69,1.78,-3.034,.54,.066,.012,cream);
  g.block(-.78,1.66,-3.034,.36,.045,.012,cream);
  for(const s of [-1,1]) {
    for(let i=0;i<23;i++) g.block(s*1.18,.13,-2.83+i*.256,.067,2.29,.105,c);
    for(const y of [0,2.45]) g.block(s*1.17,y,0,.1,.1,6.08,c);
    for(const x of [-1.165,1.165]) {
      g.block(x,0,s*2.984,.12,2.55,.112,c);
      for(const y of [.036,2.475]) g.block(x,y,s*3.041,.063,.035,.004,dark);
    }
    g.block(s*.59,.12,3.003,1.115,2.28,.04,c);
    for(const x of [.29,.89]) {
      g.block(s*x,.20,3.032,.036,2.13,.015,alloy);
      g.block(s*x,.76,3.045,.19,.045,.014,steel);
    }
    for(let i=0;i<3;i++) g.block(s*1.22,1.93-i*.12,-2.27,.01,.075,.67-i*.06,cream);
    g.block(s*1.22,.36,-2.43,.01,.17,.19,gold);
  }
  for(let i=0;i<23;i++) g.block(0,2.51,-2.84+i*.256,2.23,.033,.11,c);
  return g;
}

function worker() {
  const body=new Shape(), navy=0x243954, denim=0x365674, vest=0xfac624, stripe=0xeafad2, skin=0xba805d;
  shell(body,[0,.79,0,.38,.28,.05],[0,.99,0,.36,.29,.04],navy);
  shell(body,[0,.94,0,.36,.28,.045],[0,1.36,.005,.46,.33,.065],vest);
  shell(body,[0,1.36,.005,.46,.33,.065],[0,1.44,0,.31,.26,.055],vest);
  body.block(0,1.08,0,.397,.056,.31,stripe);
  for(const s of [-1,1])body.block(s*.13,1.12,.135,.052,.26,.032,stripe);
  body.block(0,1.39,0,.13,.13,.15,skin);
  shell(body,[0,1.45,-.009,.19,.20,.04],[0,1.665,0,.237,.24,.045],skin);
  body.block(0,1.53,-.116,.064,.06,.06,skin);
  body.block(0,1.57,.096,.20,.097,.045,0x302b29);
  body.pipe(0,1.643,-.016,.158,.03,orange,12);
  body.pipe(0,1.668,0,.14,.073,gold,12);
  body.pipe(0,1.738,0,.12,.04,gold,12);
  body.block(0,1.772,0,.08,.019,.19,gold);
  function arm() {
    const g=new Shape();
    shell(g,[0,-.28,0,.122,.138,.027],[0,.023,0,.148,.158,.034],denim);
    g.block(0,-.14,0,.15,.049,.155,stripe);
    shell(g,[0,-.48,-.034,.099,.107,.023],[0,-.25,0,.115,.125,.024],navy);
    g.block(0,-.56,-.044,.109,.094,.12,0x6a4835);
    return g;
  }
  function leg() {
    const g=new Shape();
    shell(g,[0,-.42,0,.151,.154,.03],[0,.023,0,.187,.20,.035],denim);
    shell(g,[0,-.72,.012,.127,.136,.028],[0,-.41,0,.15,.155,.03],navy);
    g.block(0,-.65,.01,.14,.04,.144,stripe);
    shell(g,[0,-.85,-.047,.163,.278,.03],[0,-.75,-.045,.166,.266,.035],rubber);
    g.block(0,-.754,.005,.149,.083,.164,0x544237);
    return g;
  }
  return {body,armL:arm(),armR:arm(),legL:leg(),legR:leg()};
}

function trafficVehicle(van) {
  const g=new Shape(), c=van?0x37bbaf:0xc65965, w=van?1.84:1.76, length=van?4.52:4.14;
  shell(g,[0,.35,0,w-.08,length,.15],[0,.83,0,w,length-.02,.14],c);
  shell(g,[0,.83,.09,w-.03,length-.32,.14],[0,van?1.73:1.31,.27,w-.24,van?3.65:2.22,.15],glass);
  if(van) g.block(0,.86,.88,1.71,.89,2.23,c);
  shell(g,[0,van?1.73:1.31,.27,w-.18,van?3.73:2.29,.14],[0,van?1.82:1.39,.28,w-.25,van?3.57:2.13,.14],van?cream:c);
  for(const s of [-1,1]) {
    for(const z of [-1.28,1.29]){
      axleDisc(g,s*(w/2-.04),.34,z,.34,.19,rubber,12);
      axleDisc(g,s*(w/2+.03),.34,z,.192,.085,alloy,10);
    }
    g.block(s*.60,.64,-length/2,.34,.13,.025,cream);
    g.block(s*.65,.56,length/2,.24,.19,.024,0xe62625);
    g.block(s*(w/2+.008),.9,-.77,.09,.1,.16,c);
    g.block(s*(w/2-.046),.80,.04,.07,.41,.09,c);
  }
  g.block(0,.41,-length/2,.85,.13,.035,rubber);
  g.block(0,.48,length/2,.34,.12,.033,cream);
  return g;
}

export function fleet(mesh) {
  const upload=shape=>mesh(shape.data);
  const person=worker();
  return {
    truck:upload(tractor()),wheel:upload(truckWheel()),
    cargo:palette.map((_,i)=>upload(freight(i))),
    person:{body:upload(person.body),armL:upload(person.armL),armR:upload(person.armR),
      legL:upload(person.legL),legR:upload(person.legR)},
    traffic:[upload(trafficVehicle(false)),upload(trafficVehicle(true))]
  };
}
