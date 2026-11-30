const cues = Object.freeze({
  objective: [[440, 0.07], [660, 0.12]],
  level: [[330, 0.07], [440, 0.07], [550, 0.14]],
  complete: [[440, 0.07], [550, 0.07], [660, 0.07], [880, 0.18]],
  locked: [[195, 0.09], [146, 0.14]],
  pickup: [[554, 0.06], [830, 0.1]],
  door: [[150, 0.1], [240, 0.14]]
});

export function createGameAudio({
  AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext
} = {}) {
  let context;
  let ready = false;
  let unlocking;

  // Call from a keyboard or pointer gesture to satisfy browser autoplay policies.
  function unlock() {
    if (ready && context.state === 'running') return Promise.resolve(true);
    if (!unlocking) {
      try {
        if (typeof AudioContext !== 'function') return Promise.resolve(false);
        context ??= new AudioContext();
        unlocking = Promise.resolve(context.resume()).then(
          () => (ready = context.state === 'running'),
          () => false
        ).finally(() => { unlocking = undefined; });
      } catch {
        return Promise.resolve(false);
      }
    }
    return unlocking;
  }

  function play(cue) {
    if (!ready || context.state !== 'running' || !Object.hasOwn(cues, cue)) return false;
    try {
      let start = context.currentTime;
      for (const [frequency, duration] of cues[cue]) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const end = start + duration;
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(frequency, start);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(0.08, start + 0.008);
        envelope.gain.linearRampToValueAtTime(0, end);
        oscillator.connect(envelope);
        envelope.connect(context.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
        oscillator.start(start);
        oscillator.stop(end);
        start = end + 0.01;
      }
      return true;
    } catch {
      return false;
    }
  }

  return { unlock, play };
}
