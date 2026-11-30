export function startGameLoop(update, {
  request = requestAnimationFrame,
  cancel = cancelAnimationFrame
} = {}) {
  let lastTime;
  let running = true;
  let frameId = request(frame);

  function frame(time) {
    if (!running) return;
    const elapsed = (time - (lastTime ?? time)) / 1000;
    lastTime = time;
    update(elapsed);
    if (running) frameId = request(frame);
  }

  return () => {
    running = false;
    cancel(frameId);
  };
}
