import { convert, fromVolume, sling, centerOfGravity, reactions, reach, pressure } from './rigging-math.mjs';

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function rows(text, width) {
  return text.trim().split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
    const fields = line.split(',').map(field => field.trim());
    if (fields.length !== width || fields.some(field => !decimal.test(field) || !Number.isFinite(Number(field)))) {
      throw new RangeError('Row ' + (index + 1) + ' needs ' + width + ' comma-separated finite numbers.');
    }
    return fields.map(Number);
  });
}

const show = (value, unit) => Number(value.toPrecision(6)) + ' ' + unit;
const degrees = value => convert(value, 'deg', 'rad');

const calculators = {
  units: (data, n) => {
    const [from, to] = data.get('pair').split(' ');
    return show(convert(n('value'), from, to), to);
  },
  volume: (_, n) => {
    const { mass, weight } = fromVolume(n('volume'), n('density'));
    return 'Mass ' + show(mass, 'kg') + ' · Weight ' + show(weight, 'N');
  },
  sling: (_, n) => 'Tension per leg ' + show(sling(n('weight'), degrees(n('angle'))), 'N'),
  cg: data => centerOfGravity(rows(data.get('rows'), 4))
    .map((value, axis) => ['X', 'Y', 'Z'][axis] + ' ' + show(value, 'm')).join(' · '),
  beam: (data, n) => {
    const [left, right] = reactions(n('span'), rows(data.get('rows'), 2));
    return 'Left ' + show(left, 'N') + ' · Right ' + show(right, 'N');
  },
  reach: (_, n) => {
    const { radius, height } = reach(n('length'), degrees(n('angle')), n('height'), n('offset'));
    return 'Radius ' + show(radius, 'm') + ' · Tip height ' + show(height, 'm');
  },
  pressure: (_, n) => 'Average pressure ' + show(pressure(n('force'), n('area')), 'Pa')
};

for (const [id, calculate] of Object.entries(calculators)) {
  const form = document.querySelector('#' + id + ' form');
  const output = form.querySelector('output');
  form.addEventListener('input', () => {
    output.textContent = '';
    output.classList.remove('error');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      output.textContent = calculate(data, name => form.elements.namedItem(name).valueAsNumber);
      output.classList.remove('error');
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      output.textContent = error.message;
      output.classList.add('error');
    }
  });
  form.querySelector('button').disabled = false;
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
