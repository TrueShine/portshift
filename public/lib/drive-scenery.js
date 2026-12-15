// Harbor landmarks in metres. The ship's origin is its waterline.
import {Shape} from './models.js';

const cream=0xffedcc, steel=0x38506a, glass=0x28617a, gold=0xffbc37, led=0xffe991;
const paints=[0xfb6734,0xe85f48,0xf08735,0xe44e49,0xe47839,0xed6734];
const boxes=[0xc94032,0x147989,0xec9b34,0x335d80,0x669a83,0xe67b47,0x7f698a];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=a=>a.map(v=>v/(Math.hypot(...a)||1));
const scale=(a,s)=>a.map(v=>v*s);
function face(g,a,b,c,d,color) {
  g.quad(a,b,c,d,unit(cross(sub(b,a),sub(c,a))),color);
}
function beam(g,a,b,width,color,thickness=width) {
  const axis=unit(sub(b,a));
  const right=unit(cross(axis,Math.abs(axis[1])>.92?[1,0,0]:[0,1,0]));
  const up=cross(axis,right);
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(scale(right,x*width/2),scale(up,y*thickness/2)));
  const ends=corners.map(v=>add(v,b)),starts=corners.map(v=>add(v,a));
  for(let i=0;i<4;i++){const j=(i+1)%4;face(g,starts[i],starts[j],ends[j],ends[i],color);}
  face(g,ends[0],ends[1],ends[2],ends[3],color);
}
function gantry(paint) {
  const g=new Shape();
  for(const x of [-10,10])for(const z of [-7,7]){
    g.block(x,0,z,2.8,.75,3.8,steel);
    g.block(x,.75,z,2.2,.7,3.4,gold);
    for(const offset of [-1,0,1])g.block(x,1.45,z+offset,2.18,.14,.45,steel);
    beam(g,[x,1.45,z],[x*.89,24,z*.77],1.26,paint,1.48);
    beam(g,[x*.96,13.8,z*.9],[x*.89,21,0],.38,paint);
    beam(g,[x*.96,13.8,z*.9],[x*.3,21,z*.77],.4,paint);
    beam(g,[x*.89,23,z*.77],[-6,36,z*.73],.56,paint);
  }
  for(const z of [-5.45,5.45]){
    g.block(-12,22.8,z,54,1.65,1.16,paint);
    g.block(-12,24.45,z,54,.55,.48,cream);
    for(let i=-38;i<15;i+=4)beam(g,[i,24.8,z],[i+2,26.5,z],.18,paint);
    g.block(-12,26.4,z,54,.24,.32,paint);
    beam(g,[-6,36,z],[-38,25,z],.16,steel);
    beam(g,[-6,36,z],[14,25,z],.16,steel);
    g.block(-6,35.75,z,.9,1.1,1.2,cream);
  }
  for(const x of [-38,-24,-10,4,14])g.block(x,22.9,0,.7,.92,11.7,paint);
  g.block(-6,35.7,0,.85,.95,11.7,paint);
  g.block(8,24.8,0,9,3.3,9.2,paint);g.block(8,28.1,0,9.4,.36,9.6,cream);
  g.block(8,21.4,6.8,3.1,2.9,2.65,gold);g.block(8,22.15,6.82,3.16,1.5,2.7,glass);
  for(let i=0;i<7;i++)g.block(5.3+i*.8,25.55,4.62,.48,1.65,.09,steel);
  for(let y=1.8;y<23;y+=.56)g.block(10.2-y*.047,y,7.88-y*.072,.55,.07,.25,cream);
  return g;
}
function ship(index) {
  const g=new Shape(), stations=[[-90,1.4],[-83,8.4],[-70,11.9],[-50,12],[52,12],[68,10.9],[82,5.3],[90,.18]];
  for(let k=1;k<stations.length;k++){
    const [[a,w],[b,v]]=stations.slice(k-1,k+1);
    for(const s of [-1,1]) {
      for(const [lo,hi,lower,upper,color] of [[-2,.8,.85,.91,0xa93d31],[.8,6.9,.91,1,0x233f56],[6.9,7.35,1,1,cream]]) {
        const stern=[s*w*lower,lo,a],bow=[s*v*lower,lo,b];
        const upperBow=[s*v*upper,hi,b],upperStern=[s*w*upper,hi,a];
        if(s<0)face(g,stern,bow,upperBow,upperStern,color);
        else face(g,upperStern,upperBow,bow,stern,color);
      }
    }
    face(g,[-w,7.35,a],[-v,7.35,b],[v,7.35,b],[w,7.35,a],0x677e83);
  }
  for(let row=0;row<9;row++)for(let col=0;col<6;col++){
    const z=-39+row*12.2,x=(col-2.5)*2.85;
    const h=2+(row*7+col*11+index)%3;
    for(let i=0;i<h;i++){
      const y=7.36+2.52*i, paint=boxes[(5*row+col*2+i+index)%boxes.length];
      g.block(x,y,z,2.78,2.46,11.95,paint);
      if(col===0||col===5)for(let n=-4;n<=4;n++)g.block(x+(col===0?-1:1)*1.40,y+.12,z+n*1.25,.045,2.16,.12,paint);
    }
  }
  g.block(0,7.35,-61,18.4,10,15,cream);
  for(let y=9;y<18;y+=2.5) for(let x=-7.4;x<9;x+=2)g.block(x,y,-53.45,1,.8,.1,glass);
  g.block(0,17.35,-61,22.8,2.7,12.4,cream);g.block(0,18.1,-61,22.9,1.4,12.55,glass);
  g.block(0,20.05,-61,23.2,.45,12.9,cream);
  g.pipe(1,20.5,-62,.25,6,cream,8);g.block(1,25.2,-62,4,.2,.25,steel);
  g.block(4,7.35,-74,4,12,5,paints[index]);g.block(4,19.35,-74,4.1,2.1,5.1,steel);
  return g;
}
function warehouse(paint) {
  const g=new Shape();
  g.block(0,0,0,42,.65,26,0x819499);g.block(0,.65,0,41.8,7.5,25.8,0xbdcbd0);
  for(const z of [-12.92,12.92]) {
    const left=[-21,8.15,z], peak=[0,10,z],right=[21,8.15,z];
    if(z>0)face(g,left,right,peak,left,cream);
    else face(g,left,peak,right,left,cream);
    for(let x=-20;x<=20;x+=1.8)g.block(x,.7,z,.11,7.45,.16,0x9cabb1);
  }
  for(const side of [-1,1]){
    face(g,[0,10.1,-13*side],[0,10.1,13*side],[21*side,8.2,13*side],[21*side,8.2,-13*side],0x59788c);
    g.block(side*20.95,7.7,0,.16,.45,26,paint);
  }
  g.block(0,7.72,12.98,42,.45,.12,paint);
  for(const x of [-13,0,13]){
    g.block(x,.6,13,8.9,5.8,.12,steel);g.block(x,.65,13.08,8.1,5.35,.13,0x788e9c);
    for(let y=1.1;y<6;y+=.58)g.block(x,y,13.15,8.1,.06,.06,0x526877);
    for(const s of [-1,1])g.block(x+s*4.46,.04,13.05,.31,1.35,.4,gold);
    g.block(x,6.8,13,2,.24,.4,led);
  }
  return g;
}
function depot(paint) {
  const g=new Shape();g.block(0,0,0,26,.4,18,0x819198);
  g.block(0,.4,0,25.7,5.7,17.8,cream);g.block(0,5.7,0,26,.5,18,paint);
  for(const z of [-8.95,8.95]){
    for(const x of [-10,-7,-4,4,7,10])g.block(x,1.8,z,2.4,2.85,.12,glass);
    g.block(0,.45,z,2.35,3.9,.15,steel);
  }
  g.block(0,5.15,8.9,13,.26,2.2,paint);
  g.block(0,6.25,-2,8,1.3,3.3,0x97aab4);
  for(let i=-2;i<=2;i++)g.block(i*1.4,6.55,-.32,.9,.55,.1,steel);
  return g;
}
function tower(paint) {
  const g=new Shape();g.block(0,0,0,9,.6,9,steel);g.block(0,.6,0,4.5,17.2,4.5,cream);
  for(let y=2;y<=15;y+=3.3)g.block(0,y,2.27,2.2,1.5,.12,glass);
  g.block(0,17.8,0,8.6,1,8.6,paint);g.block(0,18.8,0,8,3.2,8,glass);
  for(const s of [-1,1])for(const k of [-3.9,0,3.9]){
    g.block(k,18.8,s*4,.16,3.2,.18,cream);g.block(s*4,18.8,k,.18,3.2,.16,cream);
  }
  g.block(0,22,0,9.8,.45,9.8,cream);g.pipe(0,22.45,0,.2,3.15,steel,8);g.pipe(0,25.6,0,.25,.4,paint,8);
  return g;
}
function tree(){
  const g=new Shape();g.pipe(0,0,0,.29,3.6,0x83674f,7);
  for(const [x,y,z,r,color] of [[0,4.9,0,2.2,0x469063],[-1.3,3.95,.37,1.5,0x61a45e],[1.2,4.4,.57,1.35,0x78b46d]]){
    const rings=[[-.82,.54],[-.22,1],[.44,.88],[.92,.27]].map(([dy,rad],j)=>Array.from({length:7},(_,i)=>{
      const a=(i+(j%2)*.41)*2*Math.PI/7;return [x+Math.cos(a)*r*rad,y+r*dy,z+Math.sin(a)*r*rad];
    }));
    for(let i=0;i<7;i++){
      const k=(i+1)%7;
      for(let j=0;j<3;j++)face(g,rings[j][i],rings[j+1][i],rings[j+1][k],rings[j][k],color);
      face(g,rings[3][i],[x,y+r,z],rings[3][k],rings[3][k],color);
    }
  }
  return g;
}
function lamp(part='whole'){
  const g=new Shape();
  if(part==='whole'||part==='stump'){
    g.block(0,0,0,.55,.38,.55,steel);
    g.block(0,.32,0,.56,.055,.56,gold);
    g.pipe(0,.38,0,.09,.15,0x263b51,7);
    if(part==='stump')return g;
  }
  const h=part==='whole'?.38:0;
  g.pipe(0,h,0,.13,6.77,0x82979f,8);
  for(let i=0;i<3;i++)g.pipe(0,h+i*.26,0,.146,.12,gold,8);
  beam(g,[0,h+6.77,0],[1.55,h+7.47,0],.15,steel);
  g.block(1.6,h+7.35,0,.95,.2,.51,steel);
  g.block(1.68,h+7.30,0,.74,.07,.43,part==='broken'?0x162735:led);
  return g;
}
function barrier(){
  const g=new Shape();g.block(0,0,0,2.5,.27,.83,0x91a3a6);g.block(0,.27,0,2.45,.62,.56,gold);
  for(const s of [-1,1])for(let x=-1.14;x<1;x+=.55)face(g,[x,.31,s*.283],[x+.24,.31,s*.283],[x+.47,.85,s*.283],[x+.23,.85,s*.283],steel);
  return g;
}
function bridge(){
  const g=new Shape();
  g.block(0,24.8,0,460,1.2,13.1,0x7b96a1);
  for(const z of [-6.55,6.55]){g.block(0,26,z,460,1,.24,cream);
    for(const x of [-100,100]){
      g.block(x,0,z,6.7,4.3,5.1,0x8199a5);
      beam(g,[x,4.3,z],[x,73,z*.39],2.2,cream,3);
      for(const d of [-1,1])for(let i=1;i<=9;i++)
        beam(g,[x,54+i*2,z*.44],[x+d*i*10.7,26.4,z],.34,cream);
    }
  }
  for(const x of [-100,100])g.block(x,69,0,3.2,3.2,7,cream);
  for(const x of [-201,-155,0,155,201])g.block(x,0,0,3.3,24.8,8.5,0x849eaa);
  return g;
}
export function scenery(mesh,portIndex=0){
  const paint=paints[portIndex];
  const shapes={gantry:gantry(paint),ship:ship(portIndex),warehouse:warehouse(paint),depot:depot(paint),
    tower:tower(paint),tree:tree(),lamp:lamp(),stump:lamp('stump'),pole:lamp('pole'),
    darkPole:lamp('broken'),barrier:barrier(),bridge:bridge()};
  return Object.fromEntries(Object.entries(shapes).map(([key,shape])=>[key,mesh(shape.data)]));
}
