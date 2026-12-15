// North is negative Z. Street coordinates are shared with the driving world.
export const roadsX=[-136,-38,65,170];
export const roadsZ=[-179,-76,24,130,197];
export const bounds={left:-152,right:206,top:-215,bottom:215};
export const waterline=-1.42;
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

// Playable overhead view for devices without WebGL. It uses the actual
// collision footprints rather than the small chart's simplified blocks.
export function drawOverhead(canvas,state,route,target) {
  const {truck,driving,person,traffic,plan,loaded}=state;
  const player=driving ? truck : person;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h)return;
  const ratio=Math.min(devicePixelRatio||1,2,1900/Math.max(w,h));
  if(canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const scale=Math.min(w,h)/(driving?84:49);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle='#147397';ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-player.x,-player.z);
  const {left,right,top,bottom}=bounds;
  ctx.fillStyle='#8ca2a7';ctx.fillRect(left,top,right-left,bottom-top);
  ctx.strokeStyle='#f0c367';ctx.lineWidth=.85;ctx.strokeRect(left,top,right-left,bottom-top);
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const [color,width] of [['#445970',17],['#f2e8c9',.2]]){
    for(const x of roadsX)path(ctx,[[x,roadsZ[0]],[x,roadsZ.at(-1)]],color,width);
    for(const z of roadsZ)path(ctx,[[roadsX[0],z],[roadsX.at(-1),z]],color,width);
  }
  const visible=p=>Math.abs(p.x-player.x)<w/scale/2+23 && Math.abs(p.z-player.z)<h/scale/2+23;
  for(const p of plan.obstacles) {
    if(p.footOnly || !visible(p))continue;
    if(p.kind==='lamp'){
      const a=p.pole;
      const length=a?7.4*Math.sin(a.angle):0;
      const x=p.x+length*(a?.dx||0),z=p.z+length*(a?.dz||0);
      path(ctx,[[p.x,p.z],[x,z]],'#334b5e',.45);
      circle(ctx,p.x,p.z,.56,'#193651');
      circle(ctx,x,z,.42,a?.landed?'#475f73':'#ffea98');
      continue;
    }
    if(p.disabled || p.kind==='freight')continue;
    ctx.fillStyle=p.h>11?'#173d54':p.h>5?'#536f83':'#2d4258';
    ctx.fillRect(p.x-p.w*.5,p.z-p.d*.5,p.w,p.d);
    if(p.w>8 && p.d>8){
      ctx.fillStyle='#bed2d5';ctx.fillRect(p.x-p.w*.5+.45,p.z-p.d*.5+.45,p.w-.9,p.d*.45);
    }
  }
  const colors=['#ec6536','#2970b1','#0eac97','#e7ac40','#8461c3'];
  for(const p of plan.boxes){
    const box=p.body?.hitbox;
    const {x,z}=box||p;
    if(box?.sunk || !visible(box||p))continue;
    const width=(box?.w??(p.r?6.1:2.46))-.2,depth=(box?.d??(p.r?2.46:6.1))-.2;
    if(box){
      ctx.fillStyle='#152b4666';
      ctx.fillRect(x-width/2+box.h*.18,z-depth/2+box.h*.13,width,depth);
    }
    ctx.fillStyle=colors[p.c];
    ctx.fillRect(x-width/2,z-depth/2,width,depth);
    if(box){
      ctx.strokeStyle='#25394b';ctx.lineWidth=.12;
      ctx.strokeRect(x-width/2,z-depth/2,width,depth);
    }
  }
  if(!state.water)path(ctx,route.map(p=>[p.x,p.z]),'#ffca45',.69);
  if(driving){
    ctx.lineWidth=.5;ctx.strokeStyle=loaded?'#6affc6':'#ffca45';
    ctx.beginPath();ctx.arc(target.x,target.z,7.75,0,Math.PI*2);ctx.stroke();
  }
  for(const car of traffic){
    ctx.save();ctx.translate(car.x,car.z);ctx.rotate(car.yaw);
    ctx.fillStyle=car.kind?'#71ebdd':'#fd6956';ctx.fillRect(-1,-2.3,2,4.6);
    ctx.fillStyle='#14314a';ctx.fillRect(-.85,-1.3,1.7,.8);
    ctx.restore();
  }
  ctx.save();ctx.translate(truck.x,truck.z);ctx.rotate(truck.yaw);
  if(state.water){
    ctx.globalAlpha=clamp(1.23+state.water.height*.21,0,1);
    ctx.scale(1,Math.cos(state.water.angle*.8));
  }
  ctx.fillStyle='#122f44';ctx.fillRect(-1.45,-4.85,2.9,9.7);
  ctx.fillStyle='#ff9026';ctx.fillRect(-1.28,-4.7,2.56,2.98);
  ctx.fillStyle='#23455d';ctx.fillRect(-1.15,-4.46,2.3,.9);
  ctx.fillStyle=loaded?colors[state.contract.color]:'#c39d6f';
  ctx.fillRect(-1.2,-1.5,2.4,6.05);
  for(let i=0;i<6;i++){ctx.fillStyle='#ffffff6b';ctx.fillRect(-1.2,i-.96,2.4,.09);}
  polygon(ctx,[[0,-7],[-1.1,-5.4],[1.1,-5.4]],'#fff5b5');
  ctx.restore();
  if(!driving){
    circle(ctx,person.x,person.z,.75,'#143347');
    circle(ctx,person.x,person.z,.58,'#ffe167');
  }
  for(const f of state.fx){
    if(f.age<0)continue;
    ctx.globalAlpha=1-f.age/f.time;
    if(f.form==='ring'){
      ctx.beginPath();ctx.arc(f.x,f.z,f.size*(.24+1.05*Math.sqrt(f.age/f.time)),0,Math.PI*2);
      ctx.strokeStyle='#f1ffff';ctx.lineWidth=.34;ctx.stroke();
    }else{
      circle(ctx,f.x,f.z,Math.max(.19,f.size*1.4),f.form==='spark'?'#ffdf56':f.form==='dust'?'#eedfc5':'#deffff');
    }
  }
  ctx.restore();
}
