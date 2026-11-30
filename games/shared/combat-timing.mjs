// Renderer-independent combat timing used by 2D and 3D games.
export function scaledCooldown(baseMs, reductionMs, speed, minimumMs) {
  if (![baseMs, reductionMs, speed, minimumMs].every(Number.isFinite) ||
      baseMs < 0 || reductionMs < 0 || speed < 0 || minimumMs < 0) {
    throw new RangeError('Invalid combat timing');
  }
  return Math.max(minimumMs, baseMs - speed * reductionMs);
}
