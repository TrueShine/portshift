import { rotation } from './drive-pose.js';

// Perspective renderer for the waterfront. Instance attributes are shared by
// the shadow and color passes. Geometry is always in metres, with +Y up.
const worldVertex = `#version 300 es
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec3 offset;
layout(location=4) in mat3 orientation;
layout(location=7) in vec3 scale;
layout(location=8) in vec3 dye;
uniform mat4 vp, light;
out vec3 world, paint, norm, shadowUV, tint;
void main() {
  world=orientation*(vertex*scale)+offset;
  norm=orientation*(normal/scale);
  paint=color;
  tint=dye;
  shadowUV=(light*vec4(world,1.)).xyz*.5+.5;
  gl_Position=vp*vec4(world,1.);
}`;

const noise = `
float hash(vec2 p) {
  vec3 b=fract(p.xyx*vec3(.1031,.1030,.0973));
  b+=dot(b,b.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
float noise(vec2 p) {
  vec2 q=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),
    mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
}
`;

const worldFragment = `#version 300 es
precision highp float;
uniform highp sampler2DShadow shadows;
uniform vec3 eye, haze, sun, daylight;
uniform vec4 wake;
uniform float time;
in vec3 world, paint, norm, shadowUV, tint;
out vec4 result;
${noise}
float lighting(float shade) {
  vec2 f=abs(shadowUV.xy-.5);
  float dist=max(f.x,f.y);
  if(dist>.5 || shadowUV.z<0. || shadowUV.z>1.)return 1.;
  vec3 uv=vec3(shadowUV.xy,shadowUV.z-.00025-(1.-shade)*.00045);
  vec2 u=.60/vec2(textureSize(shadows,0));
  float shadow=.25*(texture(shadows,uv+vec3(-u.x,-u.y,0))+
    texture(shadows,uv+vec3(u.x,-u.y,0))+
    texture(shadows,uv+vec3(-u.x,u.y,0))+
    texture(shadows,uv+vec3(u.x,u.y,0)));
  return mix(shadow,1.,smoothstep(.37,.5,dist));
}
void main() {
  vec3 n=normalize(norm);
  float distanceToEye=length(world-eye);
  float diffuse=max(0.,dot(n,sun));
  float visibility=lighting(diffuse);
  vec3 albedo=paint*tint;
  float range=1.-smoothstep(35.,150.,distanceToEye);
  if(paint.r < -1.5) {
    vec2 p=world.xz;
    float grain=noise(p*7.5)*.058+noise(p*.38)*.035-.046;
    if(paint.r < -2.5){
      vec2 seam=abs(fract(p*.125)-.5);
      albedo=tint*(vec3(.625,.655,.67)+grain-.063*smoothstep(.491,.497,max(seam.x,seam.y))*range);
    } else {
      albedo=tint*(vec3(.27,.303,.349)+grain*(.3+.7*range));
    }
  }
  vec3 ambient=mix(vec3(.40,.44,.56),vec3(.69,.75,.84),n.y*.5+.5);
  vec3 col=albedo*(ambient+vec3(.49,.437,.36)*diffuse*visibility);
  if(paint.r < 0. && paint.r > -1.5) {
    float wave=noise(world.xz*vec2(.55,2.1)+time*.37+noise(world.xz*.35-time*.13)*3.);
    float foam=smoothstep(.75,.93,wave)*smoothstep(.26,.8,noise(world.xz*.19+time*.04));
    float depth=wave*.59+.35*noise(world.xz*.051);
    col=mix(vec3(.018,.32,.55),vec3(.085,.77,.83),depth)+foam*vec3(.72,.78,.72);
    col*=.74+.26*visibility;
    if(wake.z>=0.) {
      float t=wake.z;
      float froth=noise(world.xz*3.5+time*.83);
      float radius=length(world.xz-wake.xy)+(wave-.5)*.62;
      float crest=radius-(1.28+sqrt(t)*(3.9+wake.w));
      float ripples=.5+.5*cos(crest*5.6+froth*1.6);
      float surge=(1.-smoothstep(.08,1.42,abs(crest+.82)))*ripples;
      float churn=(1.-smoothstep(.25,2.7,t))*(1.-smoothstep(1.,4.2,radius));
      float bubbles=smoothstep(.22,.73,froth*.64+wave*.36);
      col=mix(col,vec3(.85,.99,1.),min(1.,(surge+churn)*bubbles*1.55)*(1.-smoothstep(.8,3.28,t)));
    }
  } else if(paint.r>1.) {
    col=(paint-vec3(2.))*tint;
  } else {
    col*=.82+.18*smoothstep(0.,1.5,world.y+.25*n.y);
  }
  float fog=1.-exp(-.0019*max(distanceToEye-22.,0.)-.000004*distanceToEye*distanceToEye);
  result=vec4(mix(col*daylight,haze,min(fog,.98)),1.);
}`;

const skyVertex = `#version 300 es
out vec2 screen;
void main(){
  screen=vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.;
  gl_Position=vec4(screen,1.,1.);
}`;
const skyFragment = `#version 300 es
precision highp float;
uniform vec3 front, right, up, haze, zenith;
uniform float time;
in vec2 screen;
out vec4 result;
${noise}
void main() {
  vec3 d=normalize(front+right*screen.x+up*screen.y);
  float h=clamp(d.y,0.,1.);
  vec3 sky=mix(haze,zenith,pow(min(1.,h*1.48),.51));
  vec2 p=d.xz/(h+.11)*1.4+vec2(time*.008,0);
  float a=.56*noise(p)+.28*noise(p*2.3)+.11*noise(p*5.)+.05*noise(p*11.);
  float cloud=smoothstep(.51,.70,a)*smoothstep(.018,.18,h);
  vec3 sun=normalize(vec3(.53,.31,-.77));
  float glow=max(0.,dot(d,sun));
  sky=mix(sky,mix(vec3(.86,.91,1.),vec3(1.,.99,.92),smoothstep(.55,.72,a)),cloud*.94);
  sky+=vec3(1.,.85,.44)*(.32*pow(glow,19.)+.64*pow(glow,400.));
  result=vec4(sky,1.);
}`;

// The six terminals share a street grid, with their own lighting and skyline.
const skies = [
  [0xaadfff,0x087be5, [1.04,1.01,.98]],
  [0xffd4ae,0x607dc9, [1.14,.89,.78]],
  [0xc4eff4,0x209cd4, [.98,1.04,1.05]],
  [0xffd4de,0x766dca, [1.08,.9,1.02]],
  [0x9ab7e8,0x1b4689, [.83,.9,1.07]],
  [0xd7eaf8,0x397ab6, [.98,1.01,1.05]]
];

const rgb = c => [(c>>16)/255, ((c>>8)&255)/255, (c&255)/255];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const times = (v,k) => v.map(x=>x*k);
const unit = v => times(v,1/Math.hypot(...v));
const normal = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const white = [1,1,1];
const sun = unit([.52,.85,-.39]);

function basis(direction) {
  const front=unit(direction), right=unit([-front[2],0,front[0]]);
  return {front,right,up:normal(right,front)};
}

function view(eye, right, up, front, perspective) {
  const near=.16, far=840, a=perspective ? (far+near)/(far-near) : 1;
  const w=perspective ? [...front,-dot(front,eye)] : [0,0,0,1];
  return new Float32Array([
    right[0], up[0], a*front[0], w[0],
    right[1], up[1], a*front[1], w[1],
    right[2], up[2], a*front[2], w[2],
    -dot(right,eye),-dot(up,eye),-a*dot(front,eye)-(perspective ? 2*far*near/(far-near) : 0),w[3]
  ]);
}

export function driveRenderer(canvas,index) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!gl)return null;
  const meshes=[];
  const buffers=[];
  const programs=[];
  const [skyColor,skyTop,daylight]=skies[index];
  const haze=rgb(skyColor), zenith=rgb(skyTop);
  function program(vertex,fragment) {
    const obj=gl.createProgram();
    for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const sh=gl.createShader(kind);
      gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(obj,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(obj);
    if(!gl.getProgramParameter(obj,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(obj));
    programs.push(obj);
    const names=['vp','light','time','eye','haze','sun','daylight','zenith','front','right','up','wake'];
    return Object.assign({obj},Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(obj,n)])));
  }
  const sky=program(skyVertex,skyFragment);
  const opaque=program(worldVertex,worldFragment);
  const depth=program(worldVertex,'#version 300 es\nprecision mediump float; void main(){}');
  const baseSize=Math.min(canvas.clientWidth<760 ? 1024 : 2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  let size=baseSize, quality=2,slow=0,fast=0;
  const shadows=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,shadows);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const setting of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,setting,gl.CLAMP_TO_EDGE);
  for(const setting of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,setting,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  const target=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadows,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);

  // Adapt only after a sustained frame-time change. Input, simulation, HUD
  // and map remain at full precision on integrated and mobile GPUs.
  function budget(dt) {
    if(dt<=0)return;
    slow=dt>.047 ? slow+1 : Math.max(0,slow-2);
    fast=dt<.022 ? fast+1 : Math.max(0,fast-3);
    const level=slow>=9 ? Math.max(quality-1,0) : fast>175 ? Math.min(quality+1,2) : quality;
    if(level===quality)return;
    quality=level;
    slow=fast=0;
    size=Math.min(baseSize,[640,1024,baseSize][quality]);
    gl.bindTexture(gl.TEXTURE_2D,shadows);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  }

  // Position, rotation matrix, scale and color. One instanced call
  // per type of prop keeps hundreds of containers and trees inexpensive.
  const stride=18;
  function buffer() {
    const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);return b;
  }
  function mesh(data,cast=true) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer();
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
    }
    const instances=buffer();
    for(let loc=3;loc<=8;loc++) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,3,gl.FLOAT,false,stride*4,(loc-3)*12);
      gl.vertexAttribDivisor(loc,1);
    }
    let r2=0;
    for(let i=0;i<data.length;i+=9)r2=Math.max(r2,data[i]**2+data[i+1]**2+data[i+2]**2);
    const model={vao,instances,count:data.length/9,radius:Math.sqrt(r2),cast,data:new Float32Array(stride*8),n:0};
    meshes.push(model);
    return model;
  }
  let w,h,eye,axes,sx,sy,transform,light;
  const lightAxes=basis(times(sun,-1));
  function camera(origin,aim,fov) {
    eye=origin;
    w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight);
    const pixelLimit=[290000,740000,1728000][quality];
    const dpr=Math.min(devicePixelRatio || 1,1.75,1820/Math.max(w,h),Math.sqrt(pixelLimit/(w*h)));
    if(canvas.width!==Math.floor(w*dpr) || canvas.height!==Math.floor(h*dpr)) {
      canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
    }
    axes=basis(aim.map((x,i)=>x-eye[i]));
    sy=Math.tan(fov*.5);
    sx=sy*w/h;
    transform=view(eye,times(axes.right,1/sx),times(axes.up,1/sy),axes.front,true);
    const shadowCenter=aim.map(n=>Math.round(n/3)*3);
    light=view(shadowCenter,times(lightAxes.right,1/76),times(lightAxes.up,1/76),times(lightAxes.front,1/140),false);
    for(const g of meshes)g.n=0;
  }

  function put(g,x,y,z,yaw=0,pitch=0,scale=white,dye=white,roll=0) {
    const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2],f=axes.front;
    const depth=dx*f[0]+dy*f[1]+dz*f[2];
    const radius=g.radius*Math.max(...scale);
    if(depth+radius< -14 || depth-radius>765)return;
    const side=dx*axes.right[0]+dz*axes.right[2];
    if(Math.abs(side)>(Math.max(depth,0)+radius)*sx+radius+18)return;
    if(g.data.length<(g.n+1)*stride) {
      const data=new Float32Array(g.data.length*2);
      data.set(g.data);g.data=data;
    }
    const at=g.n*stride;
    g.data[at]=x;g.data[at+1]=y;g.data[at+2]=z;
    g.data.set(typeof yaw==='number'?rotation(yaw,pitch,roll):yaw,at+3);
    g.data.set(scale,at+12);
    g.data.set(dye,at+15);
    g.n++;
  }
  function pass(shader,vp,shadowPass) {
    gl.useProgram(shader.obj);
    gl.uniformMatrix4fv(shader.vp,false,vp);
    for(const g of meshes) {
      if(!g.n || (shadowPass && !g.cast))continue;
      gl.bindVertexArray(g.vao);
      gl.drawArraysInstanced(gl.TRIANGLES,0,g.count,g.n);
    }
  }
  function draw(time,water=null,wake=null) {
    for(const g of meshes)if(g.n){
      gl.bindBuffer(gl.ARRAY_BUFFER,g.instances);
      gl.bufferData(gl.ARRAY_BUFFER,g.data.subarray(0,g.n*stride),gl.DYNAMIC_DRAW);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.viewport(0,0,size,size);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.15,1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    pass(depth,light,true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(opaque.obj);
    if(water?.entry)gl.uniform4f(opaque.wake,water.x,water.z,water.elapsed-water.entry,water.speed*.06);
    else if(wake && time-wake.at<3.3)gl.uniform4f(opaque.wake,wake.x,wake.z,time-wake.at,wake.speed*.06);
    else gl.uniform4f(opaque.wake,0,0,-1,0);
    gl.uniform3fv(opaque.eye,eye);gl.uniform3fv(opaque.haze,haze);
    gl.uniform3fv(opaque.daylight,daylight);gl.uniform3fv(opaque.sun,sun);
    gl.uniform1f(opaque.time,time);
    gl.uniformMatrix4fv(opaque.light,false,light);
    gl.bindTexture(gl.TEXTURE_2D,shadows);
    pass(opaque,transform,false);
    gl.bindVertexArray(null);
    gl.useProgram(sky.obj);
    gl.uniform3fv(sky.front,axes.front);gl.uniform3fv(sky.up,times(axes.up,sy));gl.uniform3fv(sky.right,times(axes.right,sx));
    gl.uniform3fv(sky.zenith,zenith);gl.uniform3fv(sky.haze,haze);gl.uniform1f(sky.time,time);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function project(x,y,z) {
    const v=[x-eye[0],y-eye[1],z-eye[2]];
    const d=dot(v,axes.front);
    const side=dot(v,axes.right);
    return {x:w*.5*(1+side/(sx*Math.max(.01,d))),y:h*.5*(1-dot(v,axes.up)/(sy*Math.max(.01,d))),d,side};
  }
  function destroy() {
    for(const g of meshes)gl.deleteVertexArray(g.vao);
    for(const b of buffers)gl.deleteBuffer(b);
    for(const p of programs)gl.deleteProgram(p);
    gl.deleteTexture(shadows);gl.deleteFramebuffer(target);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return {mesh,camera,put,draw,project,destroy,budget,get quality(){return quality;}};
}
