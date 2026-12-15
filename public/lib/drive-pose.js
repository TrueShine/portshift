// Column-major rotations. Local +X is right, +Y up and +Z points to the rear.
export function rotation(yaw,pitch=0,roll=0) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  if(!pitch && !roll)return [c,0,s,0,1,0,-s,0,c];
  const p=Math.cos(pitch),q=Math.sin(pitch),a=Math.cos(roll),b=Math.sin(roll);
  return [c*a-s*q*b,p*b,s*a+c*q*b,-c*b-s*q*a,p*a,-s*b+c*q*a,-s*p,-q,c*p];
}

export function transform(m,point){
  const [x,y,z]=point;
  return [m[0]*x+m[3]*y+m[6]*z,m[1]*x+m[4]*y+m[7]*z,m[2]*x+m[5]*y+m[8]*z];
}

export function compose(parent,local) {
  return [0,3,6].flatMap(i=>transform(parent,local.slice(i,i+3)));
}

// Tip a model's up vector toward the world direction (x,z) about its base.
export function tip(x,z,angle,yaw=0) {
  const c=Math.cos(angle),s=Math.sin(angle),v=1-c;
  const m=[1-x*x*v,-x*s,-x*z*v, x*s,c,z*s, -x*z*v,-z*s,1-z*z*v];
  return yaw ? compose(m,rotation(yaw)) : m;
}
