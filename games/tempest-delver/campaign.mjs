const key = 'sohstx.tempest-delver.campaign';
const schemaVersion = 1;
const classes = new Map([
  ['warrior', {name: 'Warrior', health: 26, power: 7, guard: 3}],
  ['guardian', {name: 'Guardian', health: 32, power: 4, guard: 6}],
  ['mage', {name: 'Mage', health: 20, power: 8, guard: 2}],
]);

const form = document.getElementById('campaign-start');
const classPicker = document.getElementById('campaign-class');
const status = document.getElementById('campaign-status');
for (const [id, {name, health, power, guard}] of classes) {
  classPicker.add(new Option(name + ' · HP ' + health + ' · Power ' + power + ' · Guard ' + guard, id));
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      status.textContent = 'Create a leader for Awakening.';
      form.hidden = false;
      return;
    }

    const save = JSON.parse(raw);
    if (save?.schemaVersion !== schemaVersion) {
      status.textContent = 'This campaign save requires a compatible version.';
      return;
    }

    const leader = save.party?.[0];
    const startingClass = classes.get(leader?.classId);
    if (!startingClass || !Number.isSafeInteger(leader.level) || leader.level < 1) {
      status.textContent = 'The campaign leader could not be loaded.';
      return;
    }

    status.textContent = startingClass.name + ' · Level ' + leader.level + ' · Awakening';
  } catch {
    status.textContent = 'The campaign save could not be read.';
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const classId = classPicker.value;
  const startingClass = classes.get(classId);
  if (!startingClass) return;

  try {
    if (localStorage.getItem(key) !== null) {
      form.hidden = true;
      loadCampaign();
      return;
    }

    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    const leader = {id: 'leader', classId, level: 1, xp: 0, hp: startingClass.health};
    const save = {
      schemaVersion,
      seed,
      chapterId: 'awakening',
      checkpointId: 'awakening-start',
      party: [leader],
      quests: {},
      inventory: [],
      citadel: {},
    };
    window.SohStxStorage.write(localStorage, key, save);
    form.hidden = true;
    loadCampaign();
  } catch {
    status.textContent = 'The campaign could not be saved. Try again.';
  }
});

loadCampaign();
