import { bindTouchControls } from '../shared/touch-controls.mjs';
import { STEP, jobs, rigs, hooks, createLift, estimate, tick, latch, telemetry, swing } from './model.mjs';
import { readProgress, persist, unlocked } from './save.mjs';
import { drawYard } from './yard.mjs';
import { nick } from './sprite.mjs';

const $ = id => document.getElementById(id);
const yard = $('yard').getContext('2d');
const portrait = $('nick-portrait').getContext('2d');
function drawNickPortrait() {
  const { canvas } = portrait;
  portrait.clearRect(0, 0, canvas.width, canvas.height);
  portrait.imageSmoothingEnabled = false;
  // Reuse the NickG renderer from the yard, not a replacement character.
  nick(portrait, 10, 0, 4, 'idle', 0);
}
drawNickPortrait();
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const progress = readProgress(storage);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const keys = new Set();
const pulses = new Map();
const number = value => value.toFixed(1);
const directions = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  out: ['ArrowUp', 'KeyW'], in: ['ArrowDown', 'KeyS'],
  up: ['KeyQ'], down: ['KeyE']
};
const codes = new Set([...Object.values(directions).flat(), 'Space', 'ShiftLeft', 'ShiftRight']);
let state = null;
let preview;
let creep = false;
let audio;
let finished = false;
let last = 0;
let accumulated = 0;
let meterTime = 0;
let storageMessage = '';

const nickTips = [
  'Easy on the controls. Slow is smooth, smooth is fast.',
  'Watch the swing before you lower. The load has momentum.',
  'A centered hook makes the whole job easier.',
  'Clear that barrier before traveling across the yard.',
  'Use creep mode for the last few feet of a placement.',
  'The green crosshair is your friend. Settle over it before release.'
];
let nickTipIndex = 0;
let lastNickMood = '';
function nickSays(message, mood = 'ON COMMS') {
  if ($('mentor-advice').textContent !== message) $('mentor-advice').textContent = message;
  if (lastNickMood !== mood) { $('mentor-mood').textContent = mood; lastNickMood = mood; }
}
$('mentor-tip').addEventListener('click', () => {
  nickSays(nickTips[nickTipIndex++ % nickTips.length], 'OPERATOR TIP');
});
function nickBrief(lift, isPreview = false) {
  const data = telemetry(lift);
  if (data.demand > data.capacity) return nickSays('Hold it! Your selected crane setup is over its game-rated capacity. Change the rig, boom or outriggers.', 'CHECK SETUP');
  if (isPreview) return nickSays('Job briefing: ' + jobs[lift.index].name + '. Set your hook at the balance point, check the clearance, then take it steady.', 'JOB BRIEFING');
  if (lift.result) return nickSays(lift.result.failed ? 'That lift went sideways. Reset the plan and we will get it right.' : 'Beautiful landing! That is how you run a clean yard. On to the next one!', lift.result.failed ? 'RESET & RETRY' : 'NICE WORK');
  if (lift.warning) return nickSays('Eyes up! ' + lift.warning, 'CAUTION');
  if (!lift.attached) return nickSays('Line up the hook with the yellow marker. Lower the hoist and attach when you are close.', 'PICKUP');
  if (lift.height < jobs[lift.index].obstacle[4] + 2) return nickSays('Get some height on that cargo before you cross the barrier.', 'CLEARANCE');
  if (Math.abs(data.error) < jobs[lift.index].clearance * 2) return nickSays('You are close to the landing pad. Creep in, settle the swing, then lower gently.', 'FINAL APPROACH');
  return nickSays('Good pickup. Keep the load steady and move toward the green target.', 'IN TRANSIT');
}function sound(notes) {
  if (progress.muted) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    for (const [index, note] of notes.entries()) {
      const at = audio.currentTime + index * 0.08;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = 'triangle';
      tone.frequency.value = note;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.075, at + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
      tone.connect(gain).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.14);
    }
  } catch {
    // Audio availability never affects the lift.
  }
}

function save() {
  storageMessage = persist(storage, progress) ? '' : ' · Save unavailable';
}

function rigCount() {
  return progress.scores[1] ? 3 : progress.scores[0] ? 2 : 1;
}

function setupOptions(index, recommended = false) {
  const rig = recommended ? Math.min(index, rigCount() - 1) : $('rig').selectedIndex;
  $('job').replaceChildren(...jobs.map((job, i) => {
    const status = i > unlocked(progress) ? ' · Locked' : progress.scores[i] ? ' · Best ' + progress.scores[i] : '';
    const option = new Option((i + 1) + '. ' + job.name + status);
    option.disabled = i > unlocked(progress);
    return option;
  }));
  $('job').selectedIndex = index;
  $('rig').replaceChildren(...rigs.map((crane, i) => {
    const option = new Option(crane.name + (i >= rigCount() ? ' · Locked' : ''));
    option.disabled = i >= rigCount();
    return option;
  }));
  $('rig').selectedIndex = Math.max(0, rig);
  $('damper').disabled = !progress.scores[1];
  $('damper').checked = progress.damper;
  $('workshop-label').textContent = progress.scores[1] ? '· Damper available' : '· Earn unlocks';
  updateBrief();
}

function updateBrief() {
  const index = $('job').selectedIndex;
  const job = jobs[index];
  const { mass, center } = estimate(job);
  const parts = job.parts.map(([offset, weight]) => weight + ' @ ' + (offset > 0 ? '+' : '') + offset).join(' + ');
  const balance = center === 0 ? 'center' : number(Math.abs(center)) + (center < 0 ? ' left' : ' right');
  $('job-label').textContent = 'JOB ' + String(index + 1).padStart(2, '0') + ' / ' + jobs.length;
  $('cargo').textContent = job.cargo + ' · ' + parts + ' · Load ' + mass + ' · Balance ' + balance +
    ' · Barrier ' + job.obstacle[4] + ' · Pad tolerance ' + job.clearance;
  preview = plan();
  nickBrief(preview, true);
  updateGauges(preview, true);
}

function plan() {
  return createLift($('job').selectedIndex, $('rig').selectedIndex, $('hook').selectedIndex,
    $('outriggers').checked, $('boom').value, progress.damper);
}

function updateGauges(lift, preview = false) {
  const data = telemetry(lift);
  $('capacity').textContent = number(data.demand) + ' / ' + number(data.capacity);
  $('capacity').classList.toggle('over', data.demand > data.capacity);
  $('capacity-meter').value = data.demand / data.capacity;
  $('height').textContent = preview ? '—' : number(lift.height);
  $('radius').textContent = number(lift.radius);
  $('damage').textContent = preview ? '—' : Math.min(100, Math.floor(lift.damage)) + '%';
  const wind = Math.abs(data.wind) < 0.1 ? 'calm' : number(Math.abs(data.wind)) + (data.wind > 0 ? ' east' : ' west');
  $('telemetry').textContent = 'Wind ' + wind + (preview ? ' · Pickup estimate · Game units' :
    ' · Pad Δ ' + number(data.error) + ' · Swing ' + number(lift.attached ? swing(lift) : 0) + ' · ' + Math.floor(lift.seconds) + ' s' +
    ' · Azimuth ' + number(lift.angle * 180 / Math.PI) + '°');
}

function syncMessage() {
  const message = state.warning || state.message;
  if ($('message').textContent !== message) $('message').textContent = message;
  const label = state.attached ? 'Release' : 'Attach';
  if ($('latch').textContent !== label) $('latch').textContent = label;
}

function canMove() { return Boolean(state && !state.result); }

function action(name) {
  if (!canMove()) return;
  if (name === 'latch') {
    const accepted = latch(state);
    if (accepted) sound(state.result ? [440, 554, 659, 880] : [320, 480]);
    else sound([155]);
    syncMessage();
    if (state.result) showResult();
  } else {
    pulses.set(name, 5);
  }
}

const touch = bindTouchControls($('touch-controls').parentElement, { enabled: canMove, onAction: action });

function clearInput() {
  keys.clear();
  pulses.clear();
  touch.reset();
}

function returnToPlan(index, recommended = false) {
  clearInput();
  state = null;
  $('controls').hidden = true;
  $('setup').hidden = false;
  setupOptions(index, recommended);
  $('job').focus({ preventScroll: true });
}

function showResult() {
  if (finished) return;
  finished = true;
  clearInput();
  const result = state.result;
  nickBrief(state);
  const finalJob = state.index === jobs.length - 1;
  $('result').hidden = false;
  $('result-title').textContent = result.failed ? 'Lift stopped' : finalJob ? 'Breakwater delivered' : 'Cargo delivered';
  if (!result.failed) {
    progress.scores[state.index] = Math.max(progress.scores[state.index] ?? 0, result.score);
    save();
  } else {
    sound([200, 125]);
  }
  $('result-score').textContent = result.failed ? 'Cargo damage reached 100%. Review your lift plan and try again.' :
    result.score + '/100 · Precision ' + result.precision + ' · Time ' + result.time +
    ' · Condition ' + result.condition + ' · Efficiency ' + result.efficiency + storageMessage;
  $('next').textContent = result.failed ? 'Try again' : finalJob ? 'Review jobs' : 'Next job';
  for (const button of $('controls').querySelectorAll('[data-action], #creep')) button.disabled = true;
  $('next').focus({ preventScroll: true });
}

$('setup').addEventListener('submit', event => {
  event.preventDefault();
  if ($('job').selectedIndex > unlocked(progress) || $('rig').selectedIndex >= rigCount()) return;
  state = plan();
  finished = false;
  creep = false;
  $('creep').setAttribute('aria-pressed', 'false');
  $('setup').hidden = true;
  $('controls').hidden = false;
  $('result').hidden = true;
  for (const button of $('controls').querySelectorAll('[data-action], #creep')) button.disabled = false;
  $('message').textContent = '';
  syncMessage();
  $('latch').focus({ preventScroll: true });
  sound([230, 345]);
});
$('job').addEventListener('change', () => setupOptions($('job').selectedIndex, true));
for (const id of ['rig', 'hook', 'boom', 'outriggers']) $(id).addEventListener('change', updateBrief);
$('damper').addEventListener('change', () => {
  progress.damper = $('damper').checked;
  save();
});
$('restart').addEventListener('click', () => returnToPlan(state.index));
$('next').addEventListener('click', () => {
  const next = state.result.failed ? state.index : Math.min(jobs.length - 1, state.index + 1);
  returnToPlan(next, !state.result.failed);
});
$('creep').addEventListener('click', () => {
  creep = !creep;
  $('creep').setAttribute('aria-pressed', String(creep));
});

function soundLabel() {
  $('sound').setAttribute('aria-pressed', String(!progress.muted));
  $('sound').textContent = progress.muted ? 'Sound off' : 'Sound on';
}
$('sound').addEventListener('click', () => {
  progress.muted = !progress.muted;
  soundLabel();
  save();
  sound([420]);
});

window.addEventListener('keydown', event => {
  if (!canMove() || !codes.has(event.code) || event.altKey || event.ctrlKey || event.metaKey ||
    event.target.closest('input, select, textarea, summary, a') ||
    (event.code === 'Space' && event.target.closest('button'))) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.code === 'Space' && !event.repeat) action('latch');
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  clearInput();
  accumulated = 0;
  last = 0;
});

const active = name => Number(touch.isHeld(name) || pulses.has(name) || directions[name].some(code => keys.has(code)));
const axis = value => Math.max(-1, Math.min(1, value));

function frame(now) {
  if (canMove() && !document.hidden) {
    accumulated += Math.min(0.1, (now - (last || now)) / 1000);
    while (accumulated >= STEP && canMove()) {
      const stick = touch.movement;
      tick(state, {
        slew: axis(active('left') - active('right') - stick.x),
        trolley: axis(active('out') - active('in') - stick.y),
        hoist: active('up') - active('down'),
        creep: creep || keys.has('ShiftLeft') || keys.has('ShiftRight')
      });
      for (const [name, steps] of pulses) {
        if (steps <= 1) pulses.delete(name);
        else pulses.set(name, steps - 1);
      }
      accumulated -= STEP;
    }
    if (now - meterTime > 95 || state.result) {
      updateGauges(state);
      nickBrief(state);
      syncMessage();
      meterTime = now;
    }
    if (state.result) showResult();
  } else {
    accumulated = 0;
  }
  last = now;
  drawYard(yard, state ?? preview, {
    elapsed: reducedMotion.matches ? 0 : now,
    moving: state && Math.abs(state.radialSpeed) + 40 * Math.abs(state.angularSpeed) > 5
  });
  requestAnimationFrame(frame);
}

setupOptions(unlocked(progress), true);
soundLabel();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
