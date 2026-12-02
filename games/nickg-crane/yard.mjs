import { jobs, PIVOT, position, hooks } from './model.mjs';
import { nick, frames } from './sprite.mjs';
import { animationFrame } from '../shared/game-kit.mjs';

const colors = { gold: '#ffbd59', mint: '#81f4bc', ink: '#111b2a', teal: '#314452', paper: '#e5f0e9' };

function box(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
function line(g, color, width, ...points) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}
function label(g, color, size, text, x, y) {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px monospace';
  g.fillText(text, x, y);
}

function cargo(g, shape, x, y, tint) {
  const width = shape === 'beam' ? 28 : shape === 'pump' ? 23 : 17;
  box(g, '#1a222b', x - width / 2 - 1, y - 6, width + 2, 13);
  box(g, tint, x - width / 2, y - 5, width, 10);
  box(g, '#f4d6a0', x - width / 2, y - 5, width, 2);
  for (let i = -width / 2 + 3; i < width / 2; i += 6) box(g, '#79523b', x + i, y - 2, 2, 6);
  if (shape === 'pump') {
    box(g, '#436f79', x, y - 8, 11, 12);
    box(g, '#98d1cc', x + 2, y - 7, 7, 2);
  }
}

export function drawYard(g, state, { index, hook: selectedHook, elapsed = 0, moving = false } = {}) {
  const job = jobs[state?.index ?? index ?? 0];
  const hookIndex = state?.hook ?? selectedHook ?? 1;
  const hook = state ? position(state) : { x: job.start[0] + hooks[hookIndex], y: job.start[1] };
  const height = state?.height ?? 13;
  const x = state?.x ?? job.start[0], y = state?.y ?? job.start[1];
  g.clearRect(0, 0, 320, 218);
  box(g, '#101c2a', 0, 0, 320, 218);
  box(g, '#193244', 0, 0, 320, 54);
  for (let i = 0; i < 40; i++) {
    const sx = (i * 73 + 19) % 320, sy = (i * 17) % 49;
    box(g, i % 3 ? '#29465a' : '#34586a', sx, sy, 2 + i % 5, 1);
  }
  box(g, '#ffc77c', 254, 11, 15, 17);
  box(g, '#ffc77c', 251, 14, 21, 11);
  for (let i = 0; i < 12; i++) {
    const bx = i * 29, top = 34 - (i * 11 % 15);
    box(g, '#172637', bx, top, 24, 57 - top);
    box(g, '#4b514f', bx + 3, top + 5, 3, 1);
  }
  box(g, '#222f39', 0, 54, 320, 136);
  for (let gx = 8; gx < 320; gx += 16) box(g, '#2a3942', gx, 56, 1, 131);
  for (let gy = 62; gy < 190; gy += 16) box(g, '#2a3942', 0, gy, 320, 1);
  for (let gx = 0; gx < 320; gx += 12) {
    box(g, '#677166', gx, 57, 6, 1);
    box(g, '#667368', gx, 186, 6, 1);
  }
  label(g, '#98b8bb', 6, 'PLAN VIEW / LOAD CENTER', 9, 69);
  const [px, py] = job.pad;
  box(g, '#203f3c', px - 18, py - 12, 36, 24);
  g.strokeStyle = colors.mint;
  g.lineWidth = 1;
  g.setLineDash([3, 2]);
  g.strokeRect(px - 18, py - 12, 36, 24);
  g.setLineDash([]);
  line(g, colors.mint, 1, [px - 5, py], [px + 5, py]);
  line(g, colors.mint, 1, [px, py - 4], [px, py + 4]);
  label(g, colors.mint, 6, 'PAD', px - 5, py + 19);
  const [ox, oy, ow, od, oh] = job.obstacle;
  box(g, '#17232b', ox - ow / 2 - 2, oy - od / 2 - 2, ow + 4, od + 5);
  box(g, '#a85749', ox - ow / 2, oy - od / 2, ow, od);
  for (let i = 1; i < ow - 2; i += 6) box(g, '#f3af69', ox - ow / 2 + i, oy - od / 2 + 1, 3, od - 2);
  label(g, '#ffc985', 6, String(oh), ox - 4, oy + od / 2 + 9);
  const { x: cx, y: cy } = PIVOT;
  box(g, '#141e26', cx - 17, cy - 13, 36, 28);
  if (state?.outriggers ?? true) {
    for (const dx of [-23, 18]) for (const dy of [-14, 9]) {
      box(g, '#c38750', cx + dx, cy + dy, 7, 5);
      line(g, '#ba935d', 2, [cx + dx + 3, cy + dy + 2], [cx, cy]);
    }
  }
  box(g, '#c98745', cx - 12, cy - 8, 25, 17);
  box(g, '#f2b961', cx - 11, cy - 8, 23, 4);
  box(g, '#406274', cx + 5, cy - 4, 7, 10);
  line(g, '#15212c', 8, [cx, cy], [hook.x, hook.y]);
  line(g, '#e5a34d', 5, [cx, cy], [hook.x, hook.y]);
  line(g, '#ffcf80', 1, [cx, cy - 1], [hook.x, hook.y - 1]);
  box(g, '#f2bd66', cx - 3, cy - 3, 7, 7);
  box(g, '#141e26', x - 9, y + 3, 18, 5);
  cargo(g, job.shape, x, y, state?.result && !state.result.failed ? '#8dc7a2' : '#ba845a');
  const targetX = state?.attached ? x + hooks[hookIndex] : hook.x;
  const targetY = state?.attached ? y : hook.y;
  if (state?.attached) line(g, '#d2dcd8', 1, [hook.x, hook.y], [targetX, targetY]);
  g.strokeStyle = colors.gold;
  g.lineWidth = 1;
  g.strokeRect(Math.round(targetX) - 3, Math.round(targetY) - 3, 6, 6);
  box(g, '#13222d', 0, 191, 320, 27);
  box(g, '#344754', 0, 190, 320, 1);
  label(g, colors.paper, 6, 'SIDE / HOIST', 7, 202);
  box(g, '#3e535e', 64, 212, 209, 1);
  const insetHeight = height / 4;
  const sideX = 68 + x * 0.62;
  const sideHook = 68 + hook.x * 0.62;
  line(g, colors.gold, 2, [64, 194], [275, 194]);
  line(g, '#a8bfba', 1, [sideHook, 195], [sideHook, 209 - insetHeight]);
  box(g, '#a85749', 68 + ox * 0.62 - ow * 0.3, 212 - oh / 4, ow * 0.6, oh / 4);
  box(g, colors.mint, 68 + px * 0.62 - 11, 212, 22, 2);
  box(g, colors.gold, sideHook - 1, 209 - insetHeight, 3, 2);
  box(g, '#dba36d', sideX - 5, 209 - (state?.attached ? insetHeight : 0), 10, 3);
  const action = state?.result && !state.result.failed ? 'win' : state?.attached ? 'operate' : moving ? 'walk' : 'idle';
  nick(g, 288, 184, 1, action, animationFrame({ frameCount: frames[action], fps: 5, elapsedMs: elapsed }));
}

export function drawCover(g) {
  g.save();
  g.scale(3, 3);
  drawYard(g, null, { index: 1, hook: 2 });
  box(g, '#101c2a', 0, 0, 240, 53);
  box(g, colors.gold, 13, 11, 21, 2);
  label(g, colors.gold, 9, 'NICKG', 13, 24);
  label(g, colors.paper, 19, 'CRANE OPERATOR', 12, 44);
  box(g, '#142430', 251, 90, 59, 93);
  box(g, '#374f59', 253, 92, 55, 89);
  box(g, '#253942', 255, 94, 51, 85);
  nick(g, 256, 101, 2, 'operate', 1);
  g.restore();
}

export function drawIcon(g, size) {
  g.save();
  g.scale(size / 32, size / 32);
  box(g, '#142430', 0, 0, 32, 32);
  box(g, '#283d4a', 2, 2, 28, 28);
  line(g, '#ffbd59', 3, [7, 26], [7, 8], [26, 8]);
  line(g, '#ffbd59', 2, [7, 16], [14, 8]);
  line(g, '#dae8de', 1, [22, 9], [22, 19]);
  line(g, '#81f4bc', 2, [22, 18], [22, 23], [19, 23], [19, 20]);
  box(g, '#ffbd59', 4, 25, 9, 2);
  g.restore();
}
