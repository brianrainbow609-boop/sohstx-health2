import { animationFrame } from '../shared/game-kit.mjs';

export const poses = ['idle', 'skate', 'shoot', 'check', 'celebrate', 'hit'];
const sheets = ['bev', 'london'].map(name => {
  const sheet = new Image();
  sheet.src = new URL('./sprites/' + name + '.png', import.meta.url);
  return sheet;
});

export function drawSkater(ctx, player, time, active, celebrating) {
  const moving = Math.hypot(player.vx, player.vy) > 23;
  const pose = celebrating ? 'celebrate' : player.cue > 0 ? player.pose : moving ? 'skate' : 'idle';
  const row = poses.indexOf(pose);
  const elapsed = pose === 'shoot' ? (0.32 - player.cue) * 1000
    : pose === 'check' ? (0.28 - player.cue) * 1000
    : pose === 'hit' ? (0.46 - player.cue) * 1000 : time + player.id * 55;
  const frame = ['shoot', 'check', 'hit'].includes(pose)
    ? Math.min(3, Math.max(0, Math.floor(elapsed / 77)))
    : animationFrame({ frameCount: 4, fps: pose === 'idle' ? 4 : 10, elapsedMs: elapsed });
  ctx.save();
  ctx.translate(player.x, player.y);
  if (active) {
    ctx.strokeStyle = '#0f2034';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.rotate(Math.atan2(player.fy, player.fx));
  const sheet = sheets[player.side];
  if (sheet.complete && sheet.naturalWidth) {
    ctx.drawImage(sheet, frame * 64, row * 64, 64, 64, -32, -32, 64, 64);
  } else {
    ctx.fillStyle = player.side ? '#9d203a' : '#0b6c85';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
