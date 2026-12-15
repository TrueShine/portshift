// North is negative Z. Street coordinates are shared with the driving world.
export const roadsX=[-136,-38,65,170];
export const roadsZ=[-179,-76,24,130,197];
export const bounds={left:-152,right:206,top:-215,bottom:215};
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function nearestStreets(point) {
  const vertical=roadsX.map(x=>({point:{x,z:clamp(point.z,roadsZ[0],roadsZ.at(-1))},vertical:true}));
  const horizontal=roadsZ.map(z=>({point:{x:clamp(point.x,roadsX[0],roadsX.at(-1)),z},vertical:false}));
  const streets=vertical.concat(horizontal);
  const nearest=Math.min(...streets.map(s=>distance(point,s.point)));
  return streets.filter(s=>distance(point,s.point)<=nearest+.001);
}

function simplify(points) {
  const result=[];
  for(const p of points) {
    if(result.length && distance(result.at(-1),p)<.0001) continue;
    while(result.length>=2) {
      const a=result.at(-2),b=result.at(-1);
      const abx=b.x-a.x,abz=b.z-a.z,bcx=p.x-b.x,bcz=p.z-b.z;
      if(Math.abs(abx*bcz-abz*bcx)>.0001 || abx*bcx+abz*bcz<0) break;
      result.pop();
    }
    result.push({x:p.x,z:p.z});
  }
  return result;
}

// Every cross street connects every parallel street. A shortest path therefore
// needs at most two intersections between its entry and departure streets.
export function routeTo(player,target) {
  if(!target) return [];
  let best=[],bestCost=Infinity;
  function consider(start,turns,end) {
    const path=simplify([player,start,...turns,end,target]);
    const length=path.slice(1).reduce((sum,p,i)=>sum+distance(p,path[i]),0);
    const cost=length+path.length*.00001;
    if(cost<bestCost){bestCost=cost;best=path;}
  }
  for(const a of nearestStreets(player)) for(const b of nearestStreets(target)) {
    const start=a.point,end=b.point;
    if(a.vertical!==b.vertical) {
      consider(start,[a.vertical?{x:start.x,z:end.z}:{x:end.x,z:start.z}],end);
    } else if(a.vertical && start.x===end.x || !a.vertical && start.z===end.z) {
      consider(start,[],end);
    } else if(a.vertical) {
      for(const z of roadsZ) consider(start,[{x:start.x,z},{x:end.x,z}],end);
    } else {
      for(const x of roadsX) consider(start,[{x,z:start.z},{x,z:end.z}],end);
    }
  }
  return best;
}

function path(ctx,points,stroke,width) {
  if(!points.length) return;
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);
  ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();
}
function circle(ctx,x,y,r,fill) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
function polygon(ctx,points,fill) {
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}

// Draw the harbor chart in metres, then overlay fixed-size symbols in CSS pixels.
export function drawMap(canvas,{player,truck,points=[],target,route=[],expanded=false,freight=[]}) {
  const size=Math.min(canvas.clientWidth,canvas.clientHeight);
  if(!size) return;
  const pixels=Math.round(size*Math.min(globalThis.devicePixelRatio||1,2));
  if(canvas.width!==pixels || canvas.height!==pixels){canvas.width=pixels;canvas.height=pixels;}
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  ctx.setTransform(pixels/size,0,0,pixels/size,0,0);
  const center=expanded?{x:(bounds.left+bounds.right)/2,z:0}:player;
  const scale=size/(expanded?494:219),half=size/2;
  const map=p=>[half+(p.x-center.x)*scale,half+(p.z-center.z)*scale];
  ctx.fillStyle='#123b52';ctx.fillRect(0,0,size,size);
  ctx.save();
  ctx.translate(half-center.x*scale,half-center.z*scale);
  ctx.scale(scale,scale);
  // Soundings and port structures use restrained contrast beneath the route.
  ctx.strokeStyle='#215064';ctx.lineWidth=.6/scale;ctx.beginPath();
  const span=size/scale;
  for(let x=Math.floor((center.x-span/2)/40)*40;x<center.x+span/2;x+=40){
    ctx.moveTo(x,center.z-span/2);ctx.lineTo(x,center.z+span/2);
  }
  for(let z=Math.floor((center.z-span/2)/40)*40;z<center.z+span/2;z+=40){
    ctx.moveTo(center.x-span/2,z);ctx.lineTo(center.x+span/2,z);
  }
  ctx.stroke();
  ctx.fillStyle='#385967';ctx.fillRect(bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top);
  ctx.strokeStyle='#8db0ae';ctx.lineWidth=2;ctx.strokeRect(bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top);
  for(let i=0;i<roadsX.length-1;i++)for(let j=0;j<roadsZ.length-1;j++){
    const x=roadsX[i]+14,z=roadsZ[j]+14,w=roadsX[i+1]-roadsX[i]-28,h=roadsZ[j+1]-roadsZ[j]-28;
    if(i===0) {
      for(let k=0;k<5;k++){
        ctx.fillStyle=['#557b82','#52717a','#68817e'][k%3];
        ctx.fillRect(x+k*w/5,z,w*.12,h*.43);
        ctx.fillRect(x+k*w/5,z+h*.53,w*.12,h*.43);
      }
    } else {
      ctx.fillStyle='#4c6b79';ctx.fillRect(x+w*.12,z+h*.13,w*.73,h*.70);
      ctx.fillStyle='#60808a';ctx.fillRect(x+w*.12,z+h*.13,w*.73,h*.32);
    }
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const [color,width] of [['#354e5c',20],['#88a3aa',17]]){
    for(const x of roadsX)path(ctx,[[x,roadsZ[0]],[x,roadsZ.at(-1)]],color,width);
    for(const z of roadsZ)path(ctx,[[roadsX[0],z],[roadsX.at(-1),z]],color,width);
  }
  ctx.restore();
  ctx.lineCap='round';ctx.lineJoin='round';
  const small=size<130;
  const routeWidth=small?2.3:expanded?4.6:3.1;
  for(const [color,width] of [['#493a25',routeWidth+2],['#ffce52',routeWidth]])path(ctx,route.map(map),color,width);
  for(const p of points) {
    if(target && distance(p,target)<1) continue;
    const [x,y]=map(p);circle(ctx,x,y,expanded?3.4:2,'#294350');circle(ctx,x,y,expanded?2.1:1.2,'#b3d9cc');
  }
  if(expanded && freight.length){
    const trail=freight.map(map);
    ctx.setLineDash([6,5]);
    path(ctx,trail,'#0f423e',6);
    path(ctx,trail,'#63f7c2',3.5);
    ctx.setLineDash([]);
    const [x,y]=trail.at(-1);
    circle(ctx,x,y,8.5,'#103c39');
    circle(ctx,x,y,6.5,'#63f7c2');
    circle(ctx,x,y,2.5,'#153d40');
  }
  if(truck && truck!==player && distance(truck,player)>1) {
    const [x,y]=map(truck);
    ctx.save();ctx.translate(x,y);ctx.rotate(truck.yaw||0);
    ctx.fillStyle='#173445';ctx.fillRect(-4.6,-7,9.2,14);
    ctx.fillStyle='#f28a48';ctx.fillRect(-3.3,-5.8,6.6,4.7);
    ctx.fillStyle='#e8c89e';ctx.fillRect(-3.2,.1,6.4,5.6);
    ctx.restore();
  }
  if(target) {
    const [x,y]=map(target),dx=x-half,dy=y-half;
    const edge=half-(small?8:12);
    const ratio=Math.max(Math.abs(dx),Math.abs(dy))/edge;
    if(ratio>1){
      const ex=half+dx/ratio,ey=half+dy/ratio;
      ctx.save();ctx.translate(ex,ey);ctx.rotate(Math.atan2(dx,-dy));
      polygon(ctx,[[0,-6],[5,4],[-5,4]],'#4a3821');polygon(ctx,[[0,-4],[3,3],[-3,3]],'#ffce52');ctx.restore();
    } else {
      circle(ctx,x,y,small?4:6,'#513f28');circle(ctx,x,y,small?3:4.5,'#ffcd50');circle(ctx,x,y,small?1.1:1.9,'#805131');
    }
  }
  const [px,py]=map(player),unit=small ? .77 : 1;
  ctx.save();ctx.translate(px,py);ctx.rotate(player.yaw||0);ctx.scale(unit,unit);
  polygon(ctx,[[0,-10],[7.2,7],[0,4],[-7.2,7]],'#15364a');
  polygon(ctx,[[0,-8],[5.4,5.3],[0,2.6],[-5.4,5.3]],'#f6fff1');
  polygon(ctx,[[0,-5.1],[2.8,2.4],[0,1.0],[-2.8,2.4]],'#19a69e');ctx.restore();
  const north=small?9:12;
  circle(ctx,north+2,north+2,north-2,'#173749');
  ctx.fillStyle='#f0faf5';ctx.font='bold '+(small?9:11)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('N',north+2,north+2);
}
