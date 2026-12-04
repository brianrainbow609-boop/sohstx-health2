import { awakeningAction, classes, createLeader, firstEnemy, maxHealth, startingAbilityUses } from './campaign-model.mjs';

const key = 'sohstx.tempest-delver.campaign';
const schemaVersion = 1;
const form = document.getElementById('campaign-start');
const classPicker = document.getElementById('campaign-class');
const status = document.getElementById('campaign-status');
const encounter = document.getElementById('campaign-encounter');
const report = document.getElementById('campaign-report');
const actions = [...encounter.querySelectorAll('button')];
const ability = actions.find(button => button.value === 'ability');
let rawSave;

for (const [id, {name, health, power, guard}] of classes) {
  classPicker.add(new Option(name + ' · HP ' + health + ' · Power ' + power + ' · Guard ' + guard, id));
}

function loadCampaign() {
  form.hidden = true;
  encounter.hidden = true;
  try {
    rawSave = localStorage.getItem(key);
    if (rawSave === null) {
      status.textContent = 'Create a leader for Awakening.';
      form.hidden = false;
      return;
    }

    const save = JSON.parse(rawSave);
    if (save?.schemaVersion !== schemaVersion) {
      status.textContent = 'This campaign save requires a compatible version.';
      return;
    }

    const leader = save.party?.[0];
    const startingClass = classes.get(leader?.classId);
    if (!startingClass || !Number.isSafeInteger(leader.level) || leader.level < 1 ||
        !Number.isSafeInteger(leader.xp) || leader.xp < 0 ||
        !Number.isSafeInteger(leader.hp) || leader.hp < 0 || leader.hp > maxHealth(leader)) {
      status.textContent = 'The campaign leader could not be loaded.';
      return;
    }

    status.textContent = startingClass.name + ' · Level ' + leader.level + ' · Awakening';
    const checkpoint = save.checkpointId;
    const available = [];
    if (checkpoint === 'awakening-start') {
      report.textContent = 'A stormbound sentinel blocks the path out of the ruins.';
      available.push('enter');
    } else if (checkpoint === 'awakening-encounter') {
      if (!Number.isSafeInteger(save.encounter?.enemyHp) || save.encounter.enemyHp < 1 ||
          save.encounter.enemyHp > firstEnemy.health || leader.hp === 0) {
        report.textContent = 'The encounter could not be loaded.';
      } else {
        const exchange = save.encounter.damage
          ? 'Dealt ' + save.encounter.damage + ' damage. Took ' + save.encounter.retaliation + '. '
          : '';
        report.textContent = exchange + firstEnemy.name + ' · HP ' + save.encounter.enemyHp + '/' +
          firstEnemy.health + ' · Your HP ' + leader.hp + '/' + maxHealth(leader);
        const uses = save.encounter.abilityUses ?? startingAbilityUses;
        ability.textContent = startingClass.ability + ' (' + uses + ' left)';
        ability.disabled = uses === 0;
        available.push('strike', 'ability');
      }
    } else if (checkpoint === 'awakening-defeated') {
      report.textContent = 'The sentinel drove you back. Return to the ruins at full health.';
      available.push('retry');
    } else if (checkpoint === 'awakening-cleared') {
      report.textContent = 'Sentinel defeated. ' + leader.xp + ' total XP.';
    } else {
      report.textContent = 'This campaign checkpoint requires a compatible version.';
    }

    for (const button of actions) button.hidden = !available.includes(button.value);
    encounter.hidden = false;
  } catch {
    status.textContent = 'The campaign save could not be read.';
  }
}

function updateCampaign(change) {
  const expected = rawSave;
  const update = () => {
    try {
      if (localStorage.getItem(key) !== expected) {
        loadCampaign();
        return;
      }
      const previous = JSON.parse(expected);
      const next = change(previous);
      if (next !== previous) window.SohStxStorage.write(localStorage, key, next);
      loadCampaign();
    } catch {
      status.textContent = 'The campaign could not be saved. Try again.';
    }
  };

  if (navigator.locks) {
    void navigator.locks.request(key, update).catch(() => {
      status.textContent = 'The campaign could not be saved. Try again.';
    });
  } else {
    update();
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const classId = classPicker.value;
  if (!classes.has(classId)) return;

  updateCampaign(previous => {
    if (previous !== null) return previous;
    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    return {
      schemaVersion,
      seed,
      chapterId: 'awakening',
      checkpointId: 'awakening-start',
      party: [createLeader(classId)],
      quests: {},
      inventory: [],
      citadel: {},
    };
  });
});

encounter.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (actions.includes(button) && !button.hidden) {
    updateCampaign(previous => awakeningAction(previous, button.value));
  }
});

window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) loadCampaign();
});

loadCampaign();
