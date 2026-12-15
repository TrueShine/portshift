// Small orthographic renderer. All geometry, picking and shadows share world units.
const sun = [.45, .81, .37];
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform mat4 camera, light;
uniform vec3 offset;
out vec3 world, paint, norm, sunCoord;
void main() {
  world = position + offset;
  gl_Position = camera * vec4(world,1.);
  paint = color;
  norm = normal;
  sunCoord = (light * vec4(world,1.)).xyz * .5 + .5;
}`;
const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DShadow shadow;
uniform vec3 tint;
uniform float time;
in vec3 world, paint, norm, sunCoord;
out vec4 pixel;

float hash(vec2 p) {
  return fract(sin(dot(p,vec2(117.7,321.9))) * 8758.5453);
}
float noise(vec2 p) {
  vec2 f = fract(p);
  vec2 w = f*f*(3.-2.*f);
  vec2 a = floor(p);
  return mix(mix(hash(a),hash(a+vec2(1,0)),w.x),mix(hash(a+vec2(0,1)),hash(a+1.),w.x),w.y);
}
float visibility(float diffuse) {
  if (min(sunCoord.x,sunCoord.y)<.002 || max(sunCoord.x,sunCoord.y)>.998) return 1.;
  vec2 u = .85/vec2(textureSize(shadow,0));
  float z = sunCoord.z - .00034 - (1.-diffuse)*.0005;
  return .25 * (texture(shadow,vec3(sunCoord.xy + vec2(-u.x,-u.y),z)) +
    texture(shadow,vec3(sunCoord.xy + vec2(u.x,-u.y),z)) +
    texture(shadow,vec3(sunCoord.xy + vec2(-u.x,u.y),z)) +
    texture(shadow,vec3(sunCoord.xy + vec2(u.x,u.y),z)));
}
void main() {
  vec3 n = normalize(norm);
  float d = max(dot(n,vec3(.45,.81,.37)),0.);
  float light = visibility(d);
  vec3 ambient = mix(vec3(.40,.45,.55),vec3(.70,.76,.82),n.y*.5+.5);
  vec3 col = paint * (ambient + vec3(.5,.445,.36) * d * light);
  if (paint.r < 0.) {
    vec2 q=world.xz*vec2(.79,3.7);
    float waves=noise(q+vec2(time*.22,time*.32)+noise(world.xz*.64-time*.2)*3.);
    float foam = smoothstep(.77,.94,waves)*smoothstep(.35,.8,noise(world.xz*.54+time*.075));
    float deep = noise(world.xz*.24)*.4+waves*.55;
    col = mix(vec3(.042,.35,.54),vec3(.085,.73,.80),deep);
    col += foam * vec3(.75,.85,.83);
    col *= .72+.28*light;
  } else if (paint.r > 1.) {
    col = paint - vec3(2.);
  }
  pixel=vec4(col*tint,1.);
}`;

function view(angle, elevation, targetY, width, height) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const a = Math.cos(elevation), b = Math.sin(elevation);
  const x = 2/width, y = 2/height, z = -.02;
  return new Float32Array([
    c*x,-s*b*y, s*a*z,0,
    0, a*y, b*z,0,
    -s*x,-c*b*y,c*a*z,0,
    0,-targetY*a*y,-targetY*b*z,1
  ]);
}

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if (!gl) return null;
  const cleanup = [];
  function shader(type, code) {
    const obj = gl.createShader(type);
    gl.shaderSource(obj, code);
    gl.compileShader(obj);
    if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  function program(vs, fs) {
    const prog = gl.createProgram();
    const parts = [shader(gl.VERTEX_SHADER,vs),shader(gl.FRAGMENT_SHADER,fs)];
    for (const part of parts) gl.attachShader(prog,part);
    gl.linkProgram(prog);
    for (const part of parts) gl.deleteShader(part);
    if (!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    cleanup.push(() => gl.deleteProgram(prog));
    const location = k => gl.getUniformLocation(prog,k);
    return {prog,camera:location('camera'),light:location('light'),offset:location('offset'),tint:location('tint'),time:location('time')};
  }

  const scene = program(vertex,fragment);
  const depth = program(vertex,`#version 300 es
    precision mediump float;
    void main() {}`);
  const mapSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),innerWidth < 700 ? 1024 : 2048);
  const shadow = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,shadow);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,mapSize,mapSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Cannot create shadow map');
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const light = view(Math.atan2(sun[0],sun[2]),Math.asin(sun[1]),0,28,28);
  let camera, scale, w, h, toward, right, up;

  function mesh(data) {
    const buffer = gl.createBuffer();
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(let i=0; i<3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);
    }
    cleanup.push(() => {gl.deleteBuffer(buffer); gl.deleteVertexArray(array);});
    return {array, count:data.length/9};
  }

  function lens(angle, elevation, zoom) {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2, 2048/Math.max(w,h,1));
    const px = Math.max(1,Math.round(w*dpr)), py = Math.max(1,Math.round(h*dpr));
    if(canvas.width !== px || canvas.height !== py) {
      canvas.width = px;
      canvas.height = py;
    }
    // Maintain space for the highest stack and the hoist during orbit.
    const a = Math.abs(Math.cos(angle)), b = Math.abs(Math.sin(angle));
    const spanX = 13.6*a + 8.8*b + 1.3;
    const spanY = (8.8*a + 13.6*b)*Math.sin(elevation) + 6.9*Math.cos(elevation) + 1.15;
    scale = Math.min(w/spanX, h/spanY)*zoom;
    camera = view(angle,elevation,2.05,w/scale,h/scale);
    const c = Math.cos(angle), s = Math.sin(angle);
    const b1 = Math.sin(elevation), a1 = Math.cos(elevation);
    toward = [s*a1,b1,c*a1];
    right = [c,0,-s];
    up = [-s*b1,a1,-c*b1];
  }

  function project([x,y,z]) {
    const m = camera;
    return {
      x:(1+m[0]*x+m[4]*y+m[8]*z+m[12])*w*.5,
      y:(1-m[1]*x-m[5]*y-m[9]*z-m[13])*h*.5,
      depth:m[2]*x+m[6]*y+m[10]*z,
    };
  }

  // Intersect the pixel ray with all three pairs of opposite box faces.
  function pick(x,y,center,radii) {
    let near=0, far=70;
    for (let i=0;i<3;i++) {
      const origin = (x-w/2)*right[i]/scale + (h/2-y)*up[i]/scale +
        32*toward[i] + (i===1 ? 2.05 : 0) - center[i];
      if (Math.abs(toward[i]) < .00001) {
        if (Math.abs(origin)>radii[i]) return Infinity;
        continue;
      }
      const a=(origin-radii[i])/toward[i], b=(origin+radii[i])/toward[i];
      near = Math.max(near,Math.min(a,b));
      far = Math.min(far,Math.max(a,b));
    }
    return far>=near ? near : Infinity;
  }

  function pass(p,objects,shadows) {
    gl.useProgram(p.prog);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(p.camera,false,shadows ? light : camera);
    for (const [model,x,y,z,cast=true] of objects) {
      if (shadows && !cast) continue;
      gl.bindVertexArray(model.array);
      gl.uniform3f(p.offset,x,y,z);
      gl.drawArrays(gl.TRIANGLES,0,model.count);
    }
  }

  function draw(objects, time, tint) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.viewport(0,0,mapSize,mapSize);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.2,1);
    pass(depth,objects,true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.useProgram(scene.prog);
    gl.uniformMatrix4fv(scene.light,false,light);
    gl.uniform3fv(scene.tint,tint);
    gl.uniform1f(scene.time,time);
    gl.bindTexture(gl.TEXTURE_2D,shadow);
    pass(scene,objects,false);
  }

  function destroy() {
    cleanup.forEach(f => f());
    gl.deleteTexture(shadow);
    gl.deleteFramebuffer(fbo);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return {mesh, lens, project, pick, draw, destroy};
}
