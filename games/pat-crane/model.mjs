export const STEP = 1 / 60;
export const PIVOT = { x: 160, y: 116 };
export const rigs = [
  { name: 'Yard crane', rating: 15, reach: 123 },
  { name: 'Heavy carrier', rating: 24, reach: 135 },
  { name: 'Long boom', rating: 41, reach: 148 }
];
export const jobs = [
  { name: 'First shift', cargo: 'Tool crate', shape: 'box', parts: [[-6, 2], [6, 2]],
    start: [112, 153], pad: [211, 153], wind: 0, clearance: 7,
    obstacle: [155, 153, 18, 10, 12] },
  { name: 'Foundry transfer', cargo: 'Offset beam', shape: 'beam', parts: [[-10, 2], [10, 6]],
    start: [91, 154], pad: [228, 157], wind: 0.38, clearance: 5,
    obstacle: [153, 155, 27, 12, 21] },
  { name: 'North dock', cargo: 'Pump assembly', shape: 'pump', parts: [[-12, 3], [6, 10]],
    start: [75, 155], pad: [242, 167], wind: -0.72, clearance: 4,
    obstacle: [144, 155, 31, 18, 30] },
  { name: 'Breakwater', cargo: 'Ballast skid', shape: 'beam', parts: [[-14, 4], [8, 15]],
    start: [59, 167], pad: [262, 176], wind: 1.12, clearance: 3,
    obstacle: [146, 156, 36, 22, 36] }
];
export const hooks = [-10, 0, 10];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const distance = (a, b) => Math.hypot(a.x - b[0], a.y - b[1]);
export const position = state => ({
  x: PIVOT.x + Math.cos(state.angle) * state.radius,
  y: PIVOT.y + Math.sin(state.angle) * state.radius
});

export function estimate(job) {
  const mass = job.parts.reduce((sum, [, weight]) => sum + weight, 0);
  return { mass, center: job.parts.reduce((sum, [offset, weight]) => sum + offset * weight, 0) / mass };
}

export function capacity(state) {
  return rigs[state.rig].rating * (state.outriggers ? 1 : 0.57) *
    (1 - state.radius / 330) * (state.boom === 'high' ? 0.94 : 1);
}

export function createLift(index, rig, hook, outriggers, boom = 'low', damper = false) {
  const job = jobs[index];
  const dx = job.start[0] + hooks[hook] - PIVOT.x;
  const dy = job.start[1] - PIVOT.y;
  return {
    index, rig, hook, outriggers, boom, damper, radius: Math.hypot(dx, dy), angle: Math.atan2(dy, dx),
    height: 13, radialSpeed: 0, angularSpeed: 0, hoistSpeed: 0,
    x: job.start[0], y: job.start[1], vx: 0, vy: 0, seconds: 0, work: 0, damage: 0,
    attached: false, result: null, warning: '', message: 'Lower the hook to 2 or less, then attach.'
  };
}

export function clearance(state) {
  const job = jobs[state.index];
  const [x, y, width, depth, height] = job.obstacle;
  const half = job.shape === 'beam' ? 14 : 9;
  return Math.abs(state.x - x) < width / 2 + half &&
    Math.abs(state.y - y) < depth / 2 + 5 ? height : 0;
}

export function swing(state) {
  const hook = position(state);
  return Math.hypot(state.x + hooks[state.hook] - hook.x, state.y - hook.y);
}

export function tick(state, input = {}) {
  if (state.result) return;
  const job = jobs[state.index];
  const slow = input.creep ? 0.31 : 1;
  const previous = position(state);
  state.seconds += STEP;
  state.radialSpeed += ((input.trolley || 0) * 37 * slow - state.radialSpeed) * STEP * 5;
  state.angularSpeed += ((input.slew || 0) * 0.62 * slow - state.angularSpeed) * STEP * 5;
  state.hoistSpeed += ((input.hoist || 0) * 27 * slow - state.hoistSpeed) * STEP * 8;
  state.radius = clamp(state.radius + state.radialSpeed * STEP, 24, rigs[state.rig].reach);
  state.angle = clamp(state.angle + state.angularSpeed * STEP, 0.19, 2.95);
  state.height = clamp(state.height + state.hoistSpeed * STEP, 0, state.boom === 'high' ? 62 : 33);
  const hook = position(state);
  state.work += (Math.hypot(hook.x - previous.x, hook.y - previous.y) + Math.abs(state.hoistSpeed * STEP) * 0.35);
  if (!state.attached) return;

  const desiredX = hook.x - hooks[state.hook];
  const spring = 4.7 - state.height * 0.036;
  const damping = state.damper ? 3.8 : 2.5;
  const wind = job.wind * (8 + 4 * Math.sin(state.seconds * 1.9));
  state.vx += ((desiredX - state.x) * spring - state.vx * damping + wind) * STEP;
  state.vy += ((hook.y - state.y) * spring - state.vy * damping) * STEP;
  state.x += state.vx * STEP;
  state.y += state.vy * STEP;
  const obstacleHeight = clearance(state);
  const tilt = Math.abs(hooks[state.hook] - estimate(job).center);
  const demand = estimate(job).mass * (1 + tilt * 0.009 + swing(state) * 0.012);
  state.warning = '';
  if (demand > capacity(state)) {
    state.damage += (demand / capacity(state) - 1) * STEP * 30;
    state.warning = 'Capacity exceeded. Ease off and bring the trolley inward.';
  }
  if (obstacleHeight && state.height < obstacleHeight) {
    state.damage += STEP * 35;
    state.warning = 'Barrier contact. Hoist above the striped obstruction.';
  }
  if (state.height < 1 && Math.hypot(state.vx, state.vy) > 4) {
    state.damage += STEP * 12;
    state.warning = 'Cargo dragging. Raise the hook before traveling.';
  }
  if (state.damage >= 100) state.result = { failed: true, score: 0 };
}

export function latch(state) {
  if (state.result) return false;
  const job = jobs[state.index];
  const hook = position(state);
  const { mass, center } = estimate(job);
  if (!state.attached) {
    const point = [state.x + hooks[state.hook], state.y];
    if (distance(hook, point) > 5 || state.height > 2) {
      state.message = 'Bring the hook onto the yellow pickup point and lower to 2 or less.';
      return false;
    }
    const tilt = Math.abs(hooks[state.hook] - center);
    if (tilt > 10) {
      state.message = 'Rigging rejected. Restart and select a hook closer to the balance point.';
      return false;
    }
    if (mass * (1 + tilt * 0.009) > capacity(state)) {
      state.message = 'Pickup interlock. Restart with outriggers or a stronger rig.';
      return false;
    }
    state.attached = true;
    state.message = 'Hook locked. Hoist, cross the yard, then lower over the pad.';
    return true;
  }
  const error = distance(state, job.pad);
  if (state.height > 2 || error > job.clearance || Math.hypot(state.vx, state.vy) > 4 || swing(state) > 5) {
    state.message = error > job.clearance ? 'Center the cargo on the green pad.' :
      state.height > 2 ? 'Lower the cargo to 2 or less.' : 'Hold position and let the load settle.';
    return false;
  }
  state.attached = false;
  const precision = Math.round(45 - 22 * error / job.clearance);
  const time = Math.max(0, Math.round(20 - state.seconds / 5));
  const condition = Math.round(25 * (1 - clamp(state.damage, 0, 100) / 100));
  const efficiency = Math.max(0, Math.round(10 - Math.max(0, state.work - distance({ x: job.start[0], y: job.start[1] }, job.pad)) / 30));
  state.result = { failed: false, score: precision + time + condition + efficiency, precision, time, condition, efficiency };
  return true;
}

export function telemetry(state) {
  const job = jobs[state.index];
  return {
    capacity: capacity(state),
    demand: estimate(job).mass * (1 + Math.abs(hooks[state.hook] - estimate(job).center) * 0.009 +
      (state.attached ? swing(state) * 0.012 : 0)),
    error: distance(state, job.pad),
    wind: job.wind * (8 + 4 * Math.sin(state.seconds * 1.9))
  };
}
