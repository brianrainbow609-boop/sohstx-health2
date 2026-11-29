import { qrSvg } from './qr.js';

const storagePrefix = 'sohstx-util-v1:';
const displayNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 });
const displayMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const choiceItems = value => value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
const pick = items => items[Math.floor(Math.random() * items.length)];
const message = 'Fill in the requested values.';

const definitions = [
  { id: 'calculator', category: 'Math', title: 'Scientific calculator', summary: 'Arithmetic, powers, roots and trigonometry.', fields: [
    ['a', 'First number', 'number'], ['operation', 'Operation', ['+', '−', '×', '÷', 'Power', 'Square root', 'Sin (degrees)', 'Cos (degrees)', 'Log (base 10)']], ['b', 'Second number', 'number']
  ], action: 'Calculate', run: ({ a, b, operation }) => {
    const operations = {
      '+': () => a + b, '−': () => a - b, '×': () => a * b, '÷': () => a / b, Power: () => a ** b,
      'Square root': () => Math.sqrt(a), 'Sin (degrees)': () => Math.sin(a * Math.PI / 180),
      'Cos (degrees)': () => Math.cos(a * Math.PI / 180), 'Log (base 10)': () => Math.log10(a)
    };
    const result = operations[operation]();
    return Number.isFinite(result) ? displayNumber.format(result) : 'Enter values in the operation’s domain.';
  } },
  { id: 'loan', category: 'Money', title: 'Loan calculator', summary: 'Estimate a fixed-rate monthly payment before fees.', fields: [
    ['principal', 'Loan amount in USD', 'number'], ['apr', 'Annual interest percent', 'number'], ['months', 'Term in months', 'number']
  ], action: 'Estimate payment', run: ({ principal, apr, months }) => {
    if (!(principal > 0 && apr >= 0 && Number.isSafeInteger(months) && months > 0)) return message;
    const rate = apr / 1200;
    const payment = rate === 0 ? principal / months : principal * rate / -Math.expm1(-months * Math.log1p(rate));
    const total = payment * months;
    return Number.isFinite(total) ? displayMoney.format(payment) + ' monthly · ' + displayMoney.format(total) + ' total' : message;
  } },
  { id: 'notes', category: 'Writing', title: 'Notes and checklist', summary: 'Keep notes and one checklist item per line on this device.', fields: [
    ['note', 'Notes', 'textarea'], ['items', 'Checklist items', 'textarea']
  ], setup: setupNotes },
  { id: 'qr', category: 'Tools', title: 'QR generator', summary: 'Create a QR code locally for up to 78 UTF-8 bytes.', fields: [
    ['text', 'Text or link', 'textarea']
  ], action: 'Generate QR code', run: ({ text }, card) => {
    card.querySelector('figure')?.remove();
    const bytes = new TextEncoder().encode(text);
    const capacity = bytes.some(value => value >= 128) ? 77 : 78;
    if (bytes.length === 0 || bytes.length > capacity) return 'Enter 1–' + capacity + ' UTF-8 bytes.';
    const figure = document.createElement('figure');
    figure.append(qrSvg(bytes));
    card.append(figure);
    return 'QR code ready.';
  } },
  { id: 'timer', category: 'Tools', title: 'Stopwatch and timer', summary: 'Start, pause, or reset a countdown or stopwatch.', fields: [
    ['mode', 'Mode', ['Stopwatch', 'Countdown']], ['seconds', 'Countdown seconds', 'number', '60']
  ], setup: setupTimer },
  { id: 'random', category: 'Tools', title: 'Random picker', summary: 'Pick from a list of options.', fields: [
    ['items', 'Options, one per line', 'textarea']
  ], action: 'Pick one', run: ({ items }) => pick(choiceItems(items)) ?? 'Add at least one option.' },
  { id: 'password', category: 'Tools', title: 'Password generator', summary: 'Generate a password on this device.', fields: [
    ['length', 'Length from 8 to 128', 'number', '20']
  ], action: 'Generate password', run: ({ length }) => {
    if (!Number.isSafeInteger(length) || length < 8 || length > 128) return 'Enter a length between 8 and 128.';
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const ceiling = 256 - (256 % alphabet.length);
    const entropy = new Uint8Array(128);
    let password = '';
    while (password.length < length) {
      for (const byte of crypto.getRandomValues(entropy)) {
        if (byte < ceiling) password += alphabet[byte % alphabet.length];
        if (password.length === length) break;
      }
    }
    return password;
  } },
  { id: 'ruler', category: 'Tools', title: 'Digital ruler', summary: 'Match the line to a physical 5 cm reference to calibrate.', fields: [
    ['scale', 'Calibration scale', 'range', '1'], ['unit', 'Unit', ['cm', 'in']]
  ], setup: setupRuler },
  { id: 'date', category: 'Tools', title: 'Date calculator', summary: 'Count calendar days or add days to a date.', fields: [
    ['start', 'Start date', 'date'], ['end', 'End date for difference', 'date'], ['days', 'Days to add', 'number']
  ], action: 'Calculate dates', run: ({ start, end, days }) => {
    if (!start) return 'Choose a start date.';
    const results = [];
    const dayMs = 86400000;
    const startTime = Date.parse(start + 'T00:00:00Z');
    if (end) results.push(displayNumber.format((Date.parse(end + 'T00:00:00Z') - startTime) / dayMs) + ' days between dates');
    if (Number.isSafeInteger(days)) {
      const target = new Date(startTime + dayMs * days);
      if (!Number.isNaN(target.valueOf())) results.push(target.toISOString().split('T')[0]);
    }
    return results.join(' · ') || 'Choose an end date or enter whole days to add.';
  } },
  { id: 'flashlight', category: 'Tools', title: 'Screen flashlight', summary: 'Use a white screen as a light.', fields: [], action: 'Turn on', run: (_, card) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-light';
    const off = button('Turn off');
    off.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    dialog.append(off);
    card.append(dialog);
    dialog.showModal();
    off.focus();
    return '';
  } },
  { id: 'color', category: 'Tools', title: 'Color picker', summary: 'Get HEX and RGB values from a color.', fields: [
    ['hex', 'Color', 'color', '#27cefa']
  ], live: true, run: ({ hex }) => hex.toUpperCase() + ' · rgb(' + hex.slice(1).match(/../g).map(value => parseInt(value, 16)).join(', ') + ')' },
  { id: 'pet', category: 'Play', title: 'Pet translator', summary: 'Fictional messages inspired by your pet’s mood.', fields: [
    ['pet', 'Pet', ['Dog', 'Cat', 'Bird']], ['mood', 'Mood', ['Curious', 'Sleepy', 'Excited']]
  ], action: 'Translate', run: ({ pet, mood }) => ({
    Dog: { Curious: 'What did you bring home?', Sleepy: 'Let’s call this nap number three.', Excited: 'Shoes on means adventure, right?' },
    Cat: { Curious: 'I am inspecting this box.', Sleepy: 'The sun spot belongs to me.', Excited: 'Something moved. I must chase it.' },
    Bird: { Curious: 'Do you know that sound, too?', Sleepy: 'Time to tuck my head in.', Excited: 'I have a song for the whole room.' }
  })[pet][mood] },
  { id: 'parrot', category: 'Play', title: 'Talking Parrot', summary: 'Save a phrase and hear it spoken by your device.', fields: [
    ['phrase', 'Phrase', 'textarea']
  ], setup: setupParrot },
  { id: 'wheel', category: 'Play', title: 'Decision Wheel', summary: 'Spin between choices.', fields: [
    ['choices', 'Choices, one per line', 'textarea']
  ], setup: setupWheel },
  { id: 'eight-ball', category: 'Play', title: 'Magic 8-Ball', summary: 'Ask a yes-or-no question for a playful answer.', fields: [
    ['question', 'Question', 'text']
  ], action: 'Ask', run: ({ question }) => question.trim() ? pick(['Yes.', 'Probably.', 'Ask again later.', 'Signs point to no.', 'Very likely.', 'Too soon to tell.']) : 'Enter a question first.' },
  { id: 'sound', category: 'Play', title: 'Soundboard', summary: 'Play short tones generated by your browser.', fields: [
    ['sound', 'Sound', ['Chime', 'Whistle', 'Low beep']]
  ], action: 'Play', run: ({ sound }) => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return 'Audio playback is unavailable.';
    const context = new Audio();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = sound === 'Whistle' ? 'sine' : 'triangle';
    oscillator.frequency.value = { Chime: 880, Whistle: 1400, 'Low beep': 132 }[sound];
    const start = context.currentTime;
    gain.gain.setValueAtTime(.18, start);
    gain.gain.exponentialRampToValueAtTime(.001, start + .42);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + .45);
    oscillator.onended = () => context.close();
    return 'Playing ' + sound.toLowerCase() + '.';
  } }
];

function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(storagePrefix + key)) ?? fallback; }
  catch { return fallback; }
}

function saveStorage(key, value) {
  try { localStorage.setItem(storagePrefix + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

function button(text) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  return element;
}

function fieldElement([key, name, type, initial]) {
  const label = document.createElement('label');
  label.textContent = name;
  const input = document.createElement(Array.isArray(type) ? 'select' : type === 'textarea' ? 'textarea' : 'input');
  input.dataset.input = key;
  if (Array.isArray(type)) for (const option of type) input.add(new Option(option));
  else if (type === 'textarea') input.rows = 3;
  else {
    input.type = type;
    if (type === 'number') { input.step = 'any'; input.inputMode = 'decimal'; }
  }
  if (initial !== undefined) input.value = initial;
  label.append(input);
  return label;
}

function mountTool(definition, grid) {
  const { id, title, category, summary, fields, setup, action, live, run } = definition;
  const card = document.createElement('article');
  card.className = 'utility-card';
  card.dataset.tool = id;
  card.dataset.extraTool = '';
  card.dataset.category = category;
  card.dataset.search = (title + ' ' + summary + ' ' + category).toLowerCase();
  const header = document.createElement('header');
  const copy = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = title;
  const description = document.createElement('p');
  description.textContent = summary;
  const favorite = button('Favorite');
  favorite.dataset.favorite = '';
  favorite.setAttribute('aria-label', 'Favorite ' + title);
  favorite.setAttribute('aria-pressed', 'false');
  copy.append(heading, description);
  header.append(copy, favorite);
  const inputs = document.createElement('div');
  inputs.className = 'tool-fields';
  inputs.append(...fields.map(fieldElement));
  const actions = document.createElement('div');
  actions.className = 'extra-actions';
  const output = document.createElement('output');
  output.setAttribute('aria-live', 'polite');
  card.append(header, inputs, actions, output);
  grid.append(card);
  const elements = Object.fromEntries(Array.from(inputs.querySelectorAll('[data-input]'), input => [input.dataset.input, input]));
  if (setup) setup({ card, elements, actions, output });
  else {
    const update = () => {
      const values = Object.fromEntries(Object.entries(elements).map(([name, input]) => [name, input.type === 'number' ? input.valueAsNumber : input.value]));
      output.textContent = run(values, card);
    };
    if (action) {
      const trigger = button(action);
      actions.append(trigger);
      trigger.addEventListener('click', update);
    }
    if (live) {
      inputs.addEventListener('input', update);
      update();
    }
  }
}

function setupNotes({ card, elements, output }) {
  const saved = readStorage('notes', { note: '', items: '', checked: [] });
  elements.note.value = saved.note;
  elements.items.value = saved.items;
  let checked = new Set(saved.checked);
  const list = document.createElement('div');
  list.className = 'app-task-list';
  card.append(list);
  function persist() {
    const ok = saveStorage('notes', { note: elements.note.value, items: elements.items.value, checked: [...checked] });
    output.textContent = ok ? 'Saved on this device.' : 'Device storage is unavailable.';
  }
  function render() {
    list.replaceChildren();
    const items = choiceItems(elements.items.value);
    checked = new Set([...checked].filter(key => items[Number(key.split(':', 1)[0])] === key.slice(key.indexOf(':') + 1)));
    items.forEach((item, index) => {
      const key = index + ':' + item;
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = checked.has(key);
      check.addEventListener('change', () => {
        if (check.checked) checked.add(key);
        else checked.delete(key);
        persist();
      });
      label.append(check, document.createTextNode(item));
      list.append(label);
    });
  }
  elements.note.addEventListener('input', persist);
  elements.items.addEventListener('input', () => { render(); persist(); });
  render();
}

function setupTimer({ elements, actions, output }) {
  const start = button('Start');
  const pause = button('Pause');
  const reset = button('Reset');
  actions.append(start, pause, reset);
  let elapsed = 0;
  let started = 0;
  let timer;
  const countdown = () => elements.mode.value === 'Countdown';
  const duration = () => elements.seconds.valueAsNumber * 1000;
  const validDuration = () => Number.isFinite(duration()) && duration() > 0;
  function show() {
    const current = elapsed + (timer === undefined ? 0 : performance.now() - started);
    const value = countdown() ? Math.max(0, duration() - current) : current;
    if (countdown() && !validDuration()) { output.textContent = 'Enter positive countdown seconds.'; return; }
    const seconds = countdown() ? Math.ceil(value / 1000) : Math.floor(value / 1000);
    output.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    if (countdown() && value === 0 && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
      elapsed = duration();
      output.textContent = '0:00 · Time is up.';
    }
  }
  function stop() {
    if (timer === undefined) return;
    elapsed += performance.now() - started;
    clearInterval(timer);
    timer = undefined;
  }
  function clear() { stop(); elapsed = 0; show(); }
  start.addEventListener('click', () => {
    if (timer !== undefined || (countdown() && !validDuration())) return;
    if (countdown() && elapsed >= duration()) elapsed = 0;
    started = performance.now();
    timer = setInterval(show, 200);
    show();
  });
  pause.addEventListener('click', () => { stop(); show(); });
  reset.addEventListener('click', clear);
  elements.mode.addEventListener('change', clear);
  elements.seconds.addEventListener('input', clear);
  show();
}

function setupRuler({ card, elements, output }) {
  const { scale, unit } = elements;
  scale.min = .65;
  scale.max = 1.4;
  scale.step = .01;
  scale.value = readStorage('ruler', 1);
  const ruler = document.createElement('div');
  ruler.className = 'app-ruler';
  ruler.setAttribute('aria-hidden', 'true');
  card.append(ruler);
  function render() {
    const inches = unit.value === 'in';
    ruler.style.width = (scale.valueAsNumber * (inches ? 192 : 96 * 5 / 2.54)) + 'px';
    ruler.style.backgroundSize = inches ? '12.5% 100%' : '20% 100%';
    output.textContent = (inches ? '2 in' : '5 cm') + ' · scale ' + scale.value;
  }
  scale.addEventListener('input', () => { saveStorage('ruler', scale.valueAsNumber); render(); });
  unit.addEventListener('change', render);
  render();
}

function setupParrot({ elements, actions, output }) {
  elements.phrase.value = readStorage('parrot', '');
  const save = button('Save phrase');
  const speak = button('Speak');
  actions.append(save, speak);
  save.addEventListener('click', () => {
    output.textContent = saveStorage('parrot', elements.phrase.value) ? 'Phrase saved.' : 'Device storage is unavailable.';
  });
  speak.addEventListener('click', () => {
    const text = elements.phrase.value.trim();
    if (!text || !('speechSynthesis' in window)) {
      output.textContent = text ? 'Speech is unavailable.' : 'Enter a phrase first.';
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 1.35;
    utterance.onerror = () => { output.textContent = 'Speech is unavailable.'; };
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
    output.textContent = 'Speaking…';
    utterance.onend = () => { output.textContent = 'Finished speaking.'; };
  });
}

function setupWheel({ card, elements, actions, output }) {
  const spin = button('Spin');
  const wheel = document.createElement('div');
  wheel.className = 'app-wheel';
  wheel.setAttribute('aria-hidden', 'true');
  card.append(wheel);
  actions.append(spin);
  let angle = 0;
  spin.addEventListener('click', () => {
    const items = choiceItems(elements.choices.value);
    if (items.length < 2) { output.textContent = 'Add at least two choices.'; return; }
    const index = Math.floor(Math.random() * items.length);
    const size = 360 / items.length;
    const target = 360 - (index + .5) * size;
    angle += 900 + ((target - angle - 900) % 360 + 360) % 360;
    wheel.style.background = 'conic-gradient(' + items.map((_, i) =>
      (i % 2 === 0 ? '#171717' : '#8a8a8a') + ' ' + (i * size) + 'deg ' + ((i + 1) * size) + 'deg').join(',') + ')';
    wheel.style.transform = 'rotate(' + angle + 'deg)';
    output.textContent = items[index];
  });
}

export function mountExtraTools(grid) {
  for (const definition of definitions) mountTool(definition, grid);
}
