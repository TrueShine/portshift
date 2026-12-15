// Coordinates are multiples of one container width. Each floor of the yard
// visits all three bays, in an order that varies with the job.
export const baySpacing = 1.24;
export const maxMisses = 3;
export const lanes = [-baySpacing, 0, baySpacing];

export function schedule(count, seed) {
  const result = [];
  const orders = [[1,0,2],[0,2,1],[2,0,1],[1,2,0],[2,1,0],[0,1,2]];
  for (let row = 0; result.length < count; row++) {
    let i = ((seed >>> 0) + row * 3 + Math.floor(row / 2)) % orders.length;
    if (result.at(-1) === orders[i][0]) i = (i+1) % orders.length;
    result.push(...orders[i]);
  }
  return result.slice(0, count);
}

export function evaluateDrop(x, lane, level) {
  const distance = Math.abs(x - lanes[lane]);
  const tolerance = [0, .41, .37, .34][level];
  if (distance > tolerance) return {hit:false, perfect:false, value:0};
  const perfect = distance < tolerance * .38;
  return {hit:true, perfect, value:perfect ? 100 : Math.round(100 - 35 * distance / tolerance)};
}

export function craneScore(points, count, misses) {
  return Math.max(100, Math.round(10 * points / count) - misses * 60);
}

// Integrate theta'' + damping * theta' + g/l * sin(theta) = -a/l * cos(theta)
// with short steps. Payload and trolley remain coupled across direction changes.
export function advance(rig, dt, speed) {
  const steps = Math.max(1, Math.ceil(dt * 120));
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    rig.phase += speed * step;
    rig.rail = 1.51 * Math.sin(rig.phase);
    const accel = -speed * speed * rig.rail;
    const torque = -(24 * Math.sin(rig.angle) + accel * Math.cos(rig.angle)) / .75;
    rig.omega += step * (torque - 3.5 * rig.omega);
    rig.angle += step * rig.omega;
    rig.x = rig.rail + .75 * Math.sin(rig.angle);
  }
}

export function makeRig() {
  return {phase:-Math.PI/2, rail:-1.51, x:-1.51, angle:0, omega:0};
}
