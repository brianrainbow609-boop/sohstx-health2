// Shared frame selection; no renderer or game-specific dependencies.
export function selectAnimationFrame({ fps, frameCount, elapsedMs, loop = true }) {
  if (!Number.isFinite(fps) || fps <= 0 || fps > 120 || !Number.isInteger(frameCount) ||
      frameCount < 1 || frameCount > 1024 || !Number.isFinite(elapsedMs)) {
    throw new RangeError('Invalid animation timing');
  }
  const step = Math.floor(Math.max(0, elapsedMs) * fps / 1000);
  return loop ? step % frameCount : Math.min(step, frameCount - 1);
}
