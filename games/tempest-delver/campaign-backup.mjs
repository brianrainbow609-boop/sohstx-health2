import { campaignEnemies, classes, maxHealth, partyOrders, recruits, startingAbilityUses } from './campaign-model.mjs?v=34';

export const campaignSchemaVersion = 1;
export const maxCampaignBackupBytes = 128 * 1024;

const chapters = new Set(['awakening', 'frostwood', 'ashlands', 'frostspire', 'sunken']);
const peacefulCheckpoints = new Set([
  'awakening-start', 'awakening-cleared', 'stormvault-cleared', 'cinder-cleared', 'ash-cleared',
  'marches-crossing', 'marches-cache', 'marches-cleared', 'watch-cleared', 'frost-cleared',
  'frost-signal', 'frost-shelter', 'kiln-outpost', 'summit-camp', 'sunken-quay', 'sunken-tidegate', 'drowned-archive',
]);

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integerBetween = (value, low, high) => Number.isSafeInteger(value) && value >= low && value <= high;

function healthyRosterMember(member) {
  return classes.has(member?.classId) && integerBetween(member.level, 1, Number.MAX_SAFE_INTEGER) &&
    integerBetween(member.xp, 0, Number.MAX_SAFE_INTEGER) && integerBetween(member.hp, 0, maxHealth(member));
}

export function campaignRosterProblem(save) {
  const leader = save.party?.[0];
  if (!healthyRosterMember(leader)) return 'The campaign leader could not be loaded.';
  const reserves = save.reserves === undefined ? [] : save.reserves;
  if (!Array.isArray(save.party) || save.party.length > 4 || !Array.isArray(reserves)) {
    return 'The campaign party could not be loaded.';
  }
  const companions = [...save.party.slice(1), ...reserves];
  const ids = new Set([leader.id, ...companions.map(member => member?.id)]);
  if (ids.size !== companions.length + 1 || companions.some(member =>
    !healthyRosterMember(member) || recruits.get(member.id)?.classId !== member.classId || !partyOrders.has(member.order))) {
    return 'The campaign party could not be loaded.';
  }
  return null;
}

function validCheckpoint(save) {
  if (peacefulCheckpoints.has(save.checkpointId)) return true;
  const match = /^([a-z]+)-(encounter|defeated)$/.exec(save.checkpointId);
  const enemy = match && campaignEnemies.get(match[1]);
  if (!enemy || !record(save.encounter)) return false;
  const {enemyHp, abilityUses = startingAbilityUses, turn = 0} = save.encounter;
  return integerBetween(enemyHp, 1, enemy.health) && integerBetween(abilityUses, 0, startingAbilityUses) &&
    integerBetween(turn, 0, Number.MAX_SAFE_INTEGER) && (match[2] === 'encounter' ? save.party[0].hp > 0 : save.party[0].hp === 0);
}

export function parseCampaignBackup(text) {
  const save = JSON.parse(text);
  if (!record(save) || save.schemaVersion !== campaignSchemaVersion) {
    throw new Error('Choose a Tempest Delver campaign backup from this save version.');
  }
  const problem = campaignRosterProblem(save);
  if (problem) throw new Error(problem);
  const inventory = save.inventory ?? [];
  if (!chapters.has(save.chapterId) || !integerBetween(save.seed, 0, 0xffffffff) ||
      typeof save.checkpointId !== 'string' || !validCheckpoint(save) ||
      !Array.isArray(inventory) || inventory.some(item => !record(item) || typeof item.id !== 'string' || typeof item.itemId !== 'string') ||
      new Set(inventory.map(item => item.id)).size !== inventory.length ||
      (save.quests !== undefined && !record(save.quests)) || (save.citadel !== undefined && !record(save.citadel))) {
    throw new Error('The backup has invalid campaign progress.');
  }
  return save;
}
