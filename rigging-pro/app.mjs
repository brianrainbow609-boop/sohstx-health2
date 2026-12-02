import * as math from './math.mjs';
import {MODELS} from './models.mjs';
import {openRecords, listRecords, saveRecord} from './records.mjs';

const $ = id => document.getElementById(id);
const nav = [...document.querySelectorAll('nav a')];
const sections = [...document.querySelectorAll('.panel')];
const CHECKS = [
  ['identity', 'Equipment identity and markings'],
  ['condition', 'Visible equipment condition'],
  ['documents', 'Manufacturer documentation'],
  ['site', 'Site and setup observations'],
];
const CAUTION = 'EDUCATIONAL ESTIMATE ONLY - NOT FOR ACTUAL LIFTING OR RIGGING. Theoretical calculations and draft records are for education and demonstration only. Do not use them to select equipment, determine rated capacities, or execute lifting operations. Actual operations require verified manufacturer specifications, site-specific procedures and qualified review. No lift authorization or compliance determination is provided.';
const jobForm = $('job-form');
const equipmentForm = $('equipment-form');
const selections = {jobs: null, equipment: null};
let db;
let jobs = [];
let equipment = [];
let snapshot;
const dirty = {jobs: false, equipment: false};

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function notify(message, error = false) {
  $('status').textContent = message;
  $('status').toggleAttribute('data-error', error);
}

function route() {
  const id = location.hash.slice(1);
  const active = sections.some(section => section.id === id) ? id : 'overview';
  for (const section of sections) section.hidden = section.id !== active;
  for (const link of nav) {
    if (link.hash === '#' + active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

addEventListener('hashchange', route);
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  $('workspace').focus();
});
route();

function options(select, entries, previous = select.value) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
  if (entries.some(([value]) => value === previous)) select.value = previous;
}

function recordList(id, records, table, empty) {
  const rows = records.map(record => {
    const row = element('li');
    const open = element('button', record.name);
    open.type = 'button';
    open.addEventListener('click', () => {
      edit(table, record);
      location.hash = table;
    });
    row.append(open, document.createTextNode(' · ' + (record.status || record.type)));
    return row;
  });
  $(id).replaceChildren(...(rows.length ? rows : [element('li', empty, 'hint')]));
}

async function refresh() {
  [jobs, equipment] = await Promise.all([listRecords(db, 'jobs'), listRecords(db, 'equipment')]);
  recordList('recent', jobs.slice(0, 5), 'jobs', 'No job records yet.');
  recordList('job-list', jobs, 'jobs', 'No lift plans saved.');
  recordList('equipment-list', equipment, 'equipment', 'No equipment records saved.');
  const metrics = [
    ['Saved jobs', jobs.length],
    ['Review requested', jobs.filter(job => job.status === 'Review requested').length],
    ['Jobs with inspection notes', jobs.filter(job => job.inspection?.trim()).length],
    ['Registered assets', equipment.length],
  ];
  $('metrics').replaceChildren(...metrics.map(([label, count]) => {
    const item = element('div', undefined, 'metric');
    item.append(element('strong', count), element('span', label));
    return item;
  }));
  options(jobForm.elements.equipmentId, [['', 'Select equipment'], ...equipment.map(item => [item.id, item.name])]);
  options($('attach-job'), [['', 'Select job'], ...jobs.map(job => [job.id, job.name])]);
  $('attach-form').hidden = !snapshot || !jobs.length;
}

function edit(table, record) {
  const form = table === 'jobs' ? jobForm : equipmentForm;
  if (form.inert || (dirty[table] && !confirm('Discard unsaved record edits?'))) return;
  dirty[table] = false;
  selections[table] = record ?? {id: crypto.randomUUID()};
  form.reset();
  for (const [key, value] of Object.entries(record ?? {})) {
    const input = form.elements.namedItem(key);
    if (input && typeof value === 'string') input.value = value;
  }
  if (table === 'jobs') {
    $('job-editor').textContent = record ? record.name : 'Draft lift plan';
    $('snapshots').replaceChildren(...(record?.calculations ?? []).map(item =>
      element('li', item.name + ' · ' + Object.entries(item.results).map(([label, value]) => label + ': ' + format(value)).join(', '))
    ));
    $('print-job').disabled = $('export-job').disabled = !record;
  }
  form.hidden = false;
}

jobForm.addEventListener('input', () => { dirty.jobs = true; });
equipmentForm.addEventListener('input', () => { dirty.equipment = true; });
$('new-job').addEventListener('click', () => edit('jobs'));
$('new-equipment').addEventListener('click', () => edit('equipment'));

for (const [key, labelText] of CHECKS) {
  const label = element('label', labelText);
  const select = element('select');
  select.name = 'check-' + key;
  for (const status of ['Unrecorded', 'Observation recorded', 'Follow-up needed', 'Not applicable']) {
    select.add(new Option(status, status));
  }
  label.append(select);
  $('checks').append(label);
}

for (const [table, form] of [['jobs', jobForm], ['equipment', equipmentForm]]) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!db) return notify('Local storage is unavailable.', true);
    const values = Object.fromEntries(new FormData(form));
    values.name = values.name.trim();
    if (!values.name) return notify('Enter a record name.', true);
    const submit = form.querySelector('[type=submit]');
    const selection = selections[table];
    if (table === 'jobs') {
      values.equipmentSnapshot = equipment.find(item => item.id === values.equipmentId) ?? null;
    }
    submit.disabled = true;
    form.inert = true;
    try {
      await saveRecord(db, table, {...selection, ...values});
      dirty[table] = false;
      await refresh();
      form.inert = false;
      if (selections[table] === selection) edit(table, (table === 'jobs' ? jobs : equipment).find(record => record.id === selection.id));
      notify('Record saved on this device.');
    } catch (error) {
      notify(error.message, true);
    } finally {
      submit.disabled = false;
      form.inert = false;
    }
  });
}

function field(container, name, labelText, choices) {
  const label = element('label', labelText);
  const input = element(choices ? 'select' : 'input');
  input.name = name;
  input.required = true;
  if (choices) options(input, choices);
  else {
    input.type = 'number';
    input.step = 'any';
  }
  label.append(input);
  container.append(label);
  return input;
}

function resetResult() {
  snapshot = undefined;
  $('result').textContent = '';
  $('attach-form').hidden = true;
}

function renderModel() {
  const key = $('model').value;
  const model = MODELS[key];
  const inputs = $('inputs');
  inputs.replaceChildren();
  resetResult();
  $('formula').textContent = model.formula;
  $('limits').textContent = model.limits + ' Positive magnitudes accept 10⁻⁹ to 10⁹ in the displayed units. Signed quantities accept −10⁹ to 10⁹.';
  if (key === 'convert') {
    const groups = Object.keys(math.UNITS).map(value => [value, value]);
    const group = field(inputs, 'group', 'Dimension', groups);
    const from = field(inputs, 'from', 'Source unit', []);
    const to = field(inputs, 'to', 'Target unit', []);
    const update = () => {
      const units = Object.keys(math.UNITS[group.value]).map(value => [value, value]);
      options(from, units);
      options(to, units);
    };
    group.addEventListener('change', update);
    update();
  }
  if (key === 'solidMass') {
    const shape = field(inputs, 'shape', 'Shape', [['box', 'Box'], ['cylinder', 'Cylinder']]);
    shape.addEventListener('change', () => {
      const height = $('math-form').elements.c;
      height.disabled = height.parentElement.hidden = shape.value === 'cylinder';
    });
  }
  for (const [name, label] of model.fields) field(inputs, name, label);
}

const format = value => Number(value.toPrecision(10)).toString();
options($('model'), Object.entries(MODELS).map(([key, model]) => [key, model.name]));
$('model').addEventListener('change', renderModel);
$('math-form').addEventListener('input', resetResult);
renderModel();

$('math-form').addEventListener('submit', event => {
  event.preventDefault();
  resetResult();
  const key = $('model').value;
  const model = MODELS[key];
  const inputs = Object.fromEntries(new FormData(event.currentTarget));
  for (const [name] of model.fields) {
    if (Object.hasOwn(inputs, name)) inputs[name] = event.currentTarget.elements[name].valueAsNumber;
  }
  try {
    const values = (model.run || math[key])(inputs);
    const outputLabels = key === 'convert' ? {converted: 'Converted quantity (' + inputs.to + ')'} : model.outputs;
    const results = Object.fromEntries(Object.entries(values).map(([name, value]) => [outputLabels[name], value]));
    const inputLabels = Object.fromEntries(model.fields);
    snapshot = {
      key, name: model.name, version: math.VERSION, calculatedAt: new Date().toISOString(),
      formula: model.formula, limits: model.limits, inputs, inputLabels, results,
    };
    $('result').textContent = Object.entries(results).map(([label, value]) => label + ': ' + format(value)).join(' · ');
    $('attach-form').hidden = !jobs.length;
  } catch (error) {
    $('result').textContent = error.message;
  }
});

$('attach-form').addEventListener('submit', async event => {
  event.preventDefault();
  const job = jobs.find(item => item.id === $('attach-job').value);
  if (!job || !snapshot) return;
  if ((dirty.jobs || jobForm.inert) && selections.jobs?.id === job.id) return notify('Save the open lift plan before attaching a calculation.', true);
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    await saveRecord(db, 'jobs', {...job, calculations: [...(job.calculations ?? []), snapshot]});
    resetResult();
    await refresh();
    if (selections.jobs?.id === job.id && !dirty.jobs) edit('jobs', jobs.find(item => item.id === job.id));
    notify('Calculation snapshot attached to ' + job.name + '.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
});

function report() {
  const job = selections.jobs;
  if (!job?.revision) return;
  if (dirty.jobs) {
    notify('Save your current edits before generating the report.', true);
    return;
  }
  const asset = job.equipmentSnapshot;
  const lines = [
    'NickG’s Rigging Pro · Draft job report', CAUTION, '',
    'Job: ' + job.name, 'Record ID: ' + job.id, 'Revision: ' + job.revision,
    'Last saved: ' + job.updated, 'Site: ' + job.site, 'Planned date: ' + job.date,
    'Record status: ' + job.status, 'Load: ' + job.load,
    'Load and center-of-gravity source: ' + job.loadSource, 'Configuration: ' + job.configuration,
    'Qualified review reference: ' + job.review, 'Crew notes: ' + job.crew,
    'Hazards and questions: ' + job.hazards, 'Lift plan notes: ' + job.plan, '',
    'Equipment register entry captured at plan save',
    ...(asset ? [
      'Asset: ' + asset.name + ' · ' + asset.type, 'Manufacturer: ' + asset.manufacturer,
      'Asset record ID: ' + asset.id + ' · Revision: ' + asset.revision,
      'Model and serial: ' + asset.model, 'Document reference: ' + asset.source,
      'Configuration: ' + asset.configuration, 'Entered WLL: ' + asset.wll, 'Evidence: ' + asset.notes,
    ] : ['No linked asset']), '',
    'Inspection observations · draft', ...CHECKS.map(([key, label]) => label + ': ' + job['check-' + key]),
    'Evidence and follow-up: ' + job.inspection, '', 'Idealized calculation snapshots',
  ];
  for (const item of job.calculations ?? []) {
    lines.push('', item.name + ' · Model version ' + item.version + ' · ' + item.calculatedAt,
      item.formula, item.limits,
      ...Object.entries(item.inputs).map(([key, value]) => (item.inputLabels[key] ?? key) + ': ' + value),
      ...Object.entries(item.results).map(([label, value]) => label + ': ' + value));
  }
  return lines.join('\n');
}

$('print-job').addEventListener('click', () => {
  const content = report();
  if (!content) return;
  $('print-report').textContent = content;
  print();
});

$('export-job').addEventListener('click', () => {
  const content = report();
  if (!content) return;
  const url = URL.createObjectURL(new Blob([content], {type: 'text/plain;charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = 'rigging-pro-job-' + selections.jobs.id + '.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

try {
  db = await openRecords();
  await refresh();
} catch (error) {
  notify('Local records unavailable: ' + error.message, true);
}

const sw = navigator.serviceWorker;
if (sw) {
  const scope = new URL('./', location.href).href;
  const offlineStatus = () => {
    $('offline').textContent = sw.controller?.scriptURL === scope + 'sw.js'
      ? (navigator.onLine ? 'Offline ready' : 'Offline · local records')
      : 'Preparing offline access';
  };
  sw.addEventListener('controllerchange', offlineStatus);
  addEventListener('online', offlineStatus);
  addEventListener('offline', offlineStatus);
  offlineStatus();
  sw.register('./sw.js', {scope: './'}).catch(() => { $('offline').textContent = 'Offline access unavailable'; });
} else {
  $('offline').textContent = 'Offline access unavailable';
}
