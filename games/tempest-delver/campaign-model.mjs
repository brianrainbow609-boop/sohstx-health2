import { canEnterSluiceworks, claimArchiveSupply, drownedReward, leaveDrownedArchive, useArchiveCulvert, visitDrownedArchive } from './campaign-archive.mjs?v=37';
export { drownedReward };

export const classes = new Map([
  ['warrior', {name: 'Warrior', health: 26, power: 7, guard: 3, ability: 'Heavy Slash', bonus: 3, ward: 0}],
  ['guardian', {name: 'Guardian', health: 32, power: 4, guard: 6, ability: 'Shield Bash', bonus: 3, ward: 3}],
  ['mage', {name: 'Mage', health: 20, power: 8, guard: 2, ability: 'Storm Spark', bonus: 4, ward: 0}],
  ['ranger', {name: 'Ranger', health: 24, power: 6, guard: 3, ability: 'Pinning Shot', bonus: 3, ward: 0, recruitOnly: true, focus: 3}],
]);

export const recruits = new Map([
  ['tamsin', {name: 'Tamsin', classId: 'warrior'}],
  ['ilya', {name: 'Ilya', classId: 'guardian'}],
  ['oren', {name: 'Oren', classId: 'mage'}],
  ['sable', {name: 'Sable', classId: 'ranger'}],
]);

export const partyOrders = new Map([
  ['focus', 'Focus fire'],
  ['defend', 'Defend leader'],
]);

export function canRecruit(save, id) {
  return recruits.has(id) && (id !== 'sable' || (save.checkpointId === 'frost-shelter' && canManageReserves(save))) &&
    ['awakening-start', 'awakening-defeated', 'awakening-cleared', 'stormvault-defeated', 'stormvault-cleared', 'cinder-cleared', 'ash-cleared', 'marches-cleared', 'watch-cleared', 'frost-cleared', 'frost-shelter', 'kiln-outpost'].includes(save.checkpointId) &&
    save.party.length < 4 && ![...save.party, ...(save.reserves ?? [])].some(member => member.id === id);
}

export function recruitCompanion(save, id) {
  if (!canRecruit(save, id)) return save;
  const member = {...createLeader(recruits.get(id).classId), id, order: 'focus'};
  return {...save, party: [...save.party, member]};
}

export function canManageReserves(save) {
  return ['frost-shelter', 'kiln-outpost'].includes(save.checkpointId) && hasRescuedWhitepinePatrol(save);
}

export function moveCompanionToReserve(save, id) {
  const member = save.party.find(candidate => candidate.id === id);
  if (!canManageReserves(save) || !recruits.has(id) || !member || member === save.party[0]) return save;
  return {
    ...save,
    party: save.party.filter(candidate => candidate !== member),
    reserves: [...(save.reserves ?? []), member],
  };
}

export function activateReserve(save, id) {
  const member = save.reserves?.find(candidate => candidate.id === id);
  if (!canManageReserves(save) || !member || save.party.length >= 4) return save;
  return {
    ...save,
    party: [...save.party, member],
    reserves: save.reserves.filter(candidate => candidate !== member),
  };
}

export function setPartyOrder(save, id, order) {
  const member = save.party.find(candidate => candidate.id === id);
  if (!recruits.has(id) || !member || !partyOrders.has(order) || member.order === order) return save;
  return {...save, party: save.party.map(candidate => candidate === member ? {...member, order} : candidate)};
}

export const firstEnemy = {name: 'Stormbound Sentinel', health: 21, power: 7};
const stormvaultEnemy = {name: 'Stormvault Warden', health: 30, power: 9};
const cinderEnemy = {name: 'Cinder Revenant', health: 30, power: 10, repeatCharge: true};
const ashEnemy = {name: 'Ash Gate Keeper', health: 38, power: 11, repeatCharge: true, armor: 3};
const watchEnemy = {name: 'Watchtower Hexer', health: 32, power: 11, repeatCharge: true, drainsAbility: true};
const frostEnemy = {name: 'Rimebound Beast', health: 42, power: 11, repeatCharge: true, frost: true};
const hollowEnemy = {name: 'Whitepine Stalker', health: 46, power: 12, repeatCharge: true, frost: true};
const cacheEnemy = {name: 'Rime Cache Warden', health: 44, power: 12, armor: 2, repeatCharge: true, frost: true};
const northEnemy = {name: 'Glacier Sentinel', health: 52, power: 12, frost: true, repeatCharge: true, adaptation: 4};
const ashlandsEnemy = {name: 'Ashhorn Ram', health: 58, power: 12, repeatCharge: true, heat: true};
const foundryEnemy = {name: 'Foundry Engine', health: 64, power: 13, repeatCharge: true, heat: true, armor: 2};
const spireEnemy = {name: 'Frostspire Colossus', health: 72, power: 13, repeatCharge: true, frost: true, armor: 3, enrage: 3};
const summitEnemy = {name: 'Summit Eidolon', health: 82, power: 13, repeatCharge: true, frost: true, ward: 5};
const sluiceEnemy = {name: 'Sluice Construct', health: 94, power: 14, armor: 4, repeatCharge: true};
const drownedEnemy = {name: 'Drowned Gatekeeper', health: 88, power: 14, tide: true};
export const campaignEnemies = new Map([
  ['awakening', firstEnemy],
  ['stormvault', stormvaultEnemy],
  ['cinder', cinderEnemy],
  ['ash', ashEnemy],
  ['watch', watchEnemy],
  ['frost', frostEnemy],
  ['hollow', hollowEnemy],
  ['cache', cacheEnemy],
  ['north', northEnemy],
  ['ashlands', ashlandsEnemy],
  ['foundry', foundryEnemy],
  ['spire', spireEnemy],
  ['summit', summitEnemy],
  ['drowned', drownedEnemy],
  ['sluice', sluiceEnemy],
]);

export const cinderReward = Object.freeze({
  id: 'cinder-pass-reward',
  itemId: 'cinder-sigil',
  name: 'Cinder Sigil',
});
const cinderQuestId = 'cinder-pass';
const ashQuestId = 'ash-gate';

export const ashReward = Object.freeze({id: 'ash-gate-reward', itemId: 'ash-gate-seal', name: 'Ash Gate Seal'});

export function hasAshReward(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === ashReward.id);
}

export function canEnterAshGate(save) {
  return save.checkpointId === 'cinder-cleared' && hasCitadelInfirmary(save) &&
    hasEmberEdge(save) && save.party[0]?.equipment?.weapon === emberEdge.id && save.party[0].hp > 0 &&
    save.quests?.[ashQuestId]?.status !== 'completed';
}

function completeAshGate(save) {
  const {id, itemId} = ashReward;
  return {
    ...save,
    inventory: hasAshReward(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [ashQuestId]: {status: 'completed'}},
  };
}

export const emberEdge = Object.freeze({
  id: 'citadel-ember-edge',
  itemId: 'ember-edge',
  name: 'Ember Edge',
  power: 2,
});

export function hasEmberEdge(save) {
  return Array.isArray(save.inventory) &&
    save.inventory.some(item => item?.id === emberEdge.id && item.itemId === emberEdge.itemId);
}

export function canForgeEmberEdge(save) {
  const equipment = save.party[0]?.equipment;
  return save.checkpointId === 'cinder-cleared' && hasCitadelInfirmary(save) &&
    hasCinderReward(save) && !hasEmberEdge(save) && !equipment?.weapon &&
    (equipment == null || (typeof equipment === 'object' && !Array.isArray(equipment)));
}

export function forgeEmberEdge(save) {
  if (!canForgeEmberEdge(save)) return save;
  const [leader, ...companions] = save.party;
  const {id, itemId} = emberEdge;
  return {
    ...save,
    inventory: [...save.inventory.filter(item => item?.id !== cinderReward.id), {id, itemId}],
    party: [{...leader, equipment: {...leader.equipment, weapon: id}}, ...companions],
  };
}

export function leaderAttackPower(save) {
  const [leader] = save.party;
  const weaponPower = leader.equipment?.weapon === emberEdge.id && hasEmberEdge(save) ? emberEdge.power : 0;
  return classes.get(leader.classId).power + leader.level - 1 + weaponPower;
}

export function hasCinderReward(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === cinderReward.id);
}

export function canEnterCinderPass(save) {
  return save.checkpointId === 'stormvault-cleared' && hasCitadelInfirmary(save) &&
    Array.isArray(save.inventory) && save.party[0]?.hp > 0 &&
    save.quests?.[cinderQuestId]?.status !== 'completed';
}

function completeCinderPass(save) {
  const {id, itemId} = cinderReward;
  return {
    ...save,
    inventory: hasCinderReward(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [cinderQuestId]: {status: 'completed'}},
  };
}
export const citadelReward = Object.freeze({
  id: 'stormvault-warden-reward',
  itemId: 'citadel-keystone',
  name: 'Citadel Keystone',
});

export const sentinelReward = Object.freeze({
  id: 'awakening-sentinel-reward',
  itemId: 'stormglass-shard',
  name: 'Stormglass Shard',
});

const stormvaultMap = Object.freeze({
  id: 'awakening-stormvault-map',
  itemId: 'stormvault-map',
});
const stormvaultQuestId = 'awakening-stormvault';

export function hasStormvaultMap(save) {
  return Array.isArray(save.inventory) &&
    save.inventory.some(item => item?.id === stormvaultMap.id && item.itemId === stormvaultMap.itemId);
}

export function canEnterStormvault(save) {
  return save.checkpointId === 'awakening-cleared' && hasStormvaultMap(save) &&
    save.quests?.[stormvaultQuestId]?.status === 'unlocked';
}

export function hasCitadelReward(save) {
  return Array.isArray(save.inventory) &&
    save.inventory.some(item => item?.id === citadelReward.id && item.itemId === citadelReward.itemId);
}

export function hasCitadelInfirmary(save) {
  return save.citadel?.infirmary === 1;
}

export function canBuildCitadelInfirmary(save) {
  return save.checkpointId === 'stormvault-cleared' && hasCitadelReward(save) &&
    !Object.hasOwn(save.citadel ?? {}, 'infirmary') &&
    (save.citadel == null || (typeof save.citadel === 'object' && !Array.isArray(save.citadel)));
}

export function buildCitadelInfirmary(save) {
  if (!canBuildCitadelInfirmary(save)) return save;
  return {
    ...save,
    inventory: save.inventory.filter(item => item?.id !== citadelReward.id),
    citadel: {...save.citadel, infirmary: 1},
  };
}

export function canRestAtCitadel(save) {
  return ['stormvault-cleared', 'cinder-cleared', 'ash-cleared', 'marches-cleared', 'watch-cleared', 'frost-cleared'].includes(save.checkpointId) && hasCitadelInfirmary(save) &&
    save.party.some(member => member.hp < maxHealth(member));
}

export function restAtCitadel(save) {
  if (!canRestAtCitadel(save)) return save;
  return restorePartyHealth(save);
}

function restorePartyHealth(save) {
  return {...save, party: save.party.map(member => ({...member, hp: maxHealth(member)}))};
}

function completeStormvault(save) {
  const {id, itemId} = citadelReward;
  return {
    ...save,
    inventory: hasCitadelReward(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [stormvaultQuestId]: {status: 'completed'}},
  };
}

export function canClaimSentinelReward(save) {
  return save.checkpointId === 'awakening-cleared' &&
    !hasSentinelReward(save) && !hasStormvaultMap(save) &&
    !Object.hasOwn(save.quests ?? {}, stormvaultQuestId) &&
    (save.inventory === undefined || Array.isArray(save.inventory));
}

export function canTradeForStormvaultMap(save) {
  return save.checkpointId === 'awakening-cleared' &&
    hasSentinelReward(save) && !hasStormvaultMap(save) &&
    (save.quests == null || (typeof save.quests === 'object' && !Array.isArray(save.quests))) &&
    !Object.hasOwn(save.quests ?? {}, stormvaultQuestId);
}

export function tradeForStormvaultMap(save) {
  if (!canTradeForStormvaultMap(save)) return save;
  const {id, itemId} = stormvaultMap;
  const inventory = save.inventory.filter(item => item?.id !== sentinelReward.id);
  return {
    ...save,
    inventory: [...inventory, {id, itemId}],
    quests: {...save.quests, [stormvaultQuestId]: {status: 'unlocked'}},
  };
}

export function hasSentinelReward(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === sentinelReward.id);
}

function grantSentinelReward(save) {
  if (!canClaimSentinelReward(save)) return save;
  const {id, itemId} = sentinelReward;
  return {...save, inventory: [...(save.inventory ?? []), {id, itemId}]};
}

const victoryXp = 20;
const healthPerLevel = 4;
export const startingAbilityUses = 2;

export function createLeader(classId) {
  return {id: 'leader', classId, level: 1, xp: 0, hp: classes.get(classId).health};
}

export function maxHealth(leader) {
  return classes.get(leader.classId).health + (leader.level - 1) * healthPerLevel;
}

export function isEnemyCharging(encounter, enemy = firstEnemy) {
  const turn = encounter.turn ?? 0;
  return enemy.repeatCharge ? turn % 3 === 2 : turn === 2;
}

const marchesQuestId = 'ember-marches';
const ravineHealthCost = 4;
export const marchesRoutes = new Map([
  ['causeway', {name: 'Stone Causeway', supplies: 1, healthCost: 0}],
  ['ravine', {name: 'Cinder Ravine', supplies: 2, healthCost: ravineHealthCost}],
]);

export function canScoutMarches(save) {
  return save.checkpointId === 'ash-cleared' && hasAshReward(save) &&
    save.quests?.[marchesQuestId]?.status !== 'completed';
}

export function canTakeMarchesRoute(save, routeId) {
  const route = marchesRoutes.get(routeId);
  return save.checkpointId === 'marches-crossing' && route &&
    (!route.healthCost || save.party.every(member => member.hp > route.healthCost));
}

function marchesAction(save, action) {
  if (action === 'scout-marches' && canScoutMarches(save)) {
    return {...save, checkpointId: 'marches-crossing',
      quests: {...save.quests, [marchesQuestId]: {status: 'active'}}};
  }
  if (action === 'return-marches' && save.checkpointId === 'marches-crossing') {
    return {...save, checkpointId: 'ash-cleared'};
  }
  if (canTakeMarchesRoute(save, action)) {
    const {healthCost} = marchesRoutes.get(action);
    return {
      ...save,
      checkpointId: 'marches-cache',
      party: healthCost ? save.party.map(member => ({...member, hp: member.hp - healthCost})) : save.party,
      quests: {...save.quests, [marchesQuestId]: {status: 'active', route: action}},
    };
  }
  const quest = save.quests?.[marchesQuestId];
  const route = marchesRoutes.get(quest?.route);
  if (action === 'recover-marches' && save.checkpointId === 'marches-cache' &&
      quest?.status === 'active' && route) {
    const supplies = save.citadel?.supplies ?? 0;
    if (!Number.isSafeInteger(supplies) || supplies < 0 || !Number.isSafeInteger(supplies + route.supplies)) return save;
    return {
      ...save,
      checkpointId: 'marches-cleared',
      citadel: {...save.citadel, supplies: supplies + route.supplies},
      quests: {...save.quests, [marchesQuestId]: {...quest, status: 'completed'}},
    };
  }
  return save;
}

const watchQuestId = 'marches-watchtower';
const frostQuestId = 'frostwood-trail';

export const frostReward = Object.freeze({
  id: 'frostwood-trail-reward', itemId: 'frostwood-trail-chart', name: 'Frostwood Trail Chart',
});

export function hasFrostReward(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === frostReward.id);
}

export function canTravelToFrostwood(save) {
  return save.checkpointId === 'watch-cleared' && save.citadel?.watchtowerSecured === true &&
    save.quests?.[frostQuestId]?.status !== 'completed' && Array.isArray(save.inventory) && save.party[0]?.hp > 0;
}

function completeFrostTrail(save) {
  const {id, itemId} = frostReward;
  return {
    ...save,
    quests: {...save.quests, [frostQuestId]: {status: 'completed'}},
    inventory: hasFrostReward(save) ? save.inventory : [...save.inventory, {id, itemId}],
  };
}

const frostShelterQuestId = 'frostwood-shelter';
const hollowQuestId = 'whitepine-patrol';
const cacheQuestId = 'rime-cache';

export const cacheLens = Object.freeze({
  id: 'rime-cache-lens', itemId: 'rimeglass-lens', name: 'Rimeglass Lens',
});

export function hasCacheLens(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === cacheLens.id);
}

const signalQuestId = 'frostwood-beacon';
const northQuestId = 'northern-trail';
const ashlandsQuestId = 'ashlands-crossing';
const salvageQuestId = 'kiln-salvage';
const foundryQuestId = 'kiln-foundry';
const spireQuestId = 'frostspire-trailhead';
const summitQuestId = 'frostspire-summit';
const tidegateQuestId = 'sunken-tidegate';
const drownedQuestId = 'sunken-gatekeeper';
export const spireReward = Object.freeze({id: 'frostspire-ridge-crest', itemId: 'ridge-crest', name: 'Ridge Crest'});
export const summitReward = Object.freeze({id: 'frostspire-summit-star', itemId: 'summit-star', name: 'Summit Star'});

export function hasFloodmarkCompass(save) {
  return hasInventoryItem(save, drownedReward);
}

export function canTravelSunkenQuay(save) {
  return save.checkpointId === 'summit-camp' && hasSummitStar(save);
}

export function canRestAtSunkenQuay(save) {
  return save.checkpointId === 'sunken-quay' && save.party.some(member => member.hp < maxHealth(member));
}

export function restAtSunkenQuay(save) {
  return canRestAtSunkenQuay(save) ? restorePartyHealth(save) : save;
}

const tidePhases = ['high', 'falling', 'low', 'rising'];
function tideStep(save) {
  const step = save.quests?.[tidegateQuestId]?.step;
  return Number.isSafeInteger(step) && step >= 0 && step < tidePhases.length ? step : 0;
}

export function sunkenTide(save) {
  return tidePhases[tideStep(save)];
}

export function hasOpenedTidegate(save) {
  return save.quests?.[tidegateQuestId]?.status === 'completed';
}

export function canEnterDrownedGate(save) {
  return save.checkpointId === 'sunken-quay' && hasOpenedTidegate(save) && Array.isArray(save.inventory) &&
    save.party[0]?.hp > 0 && save.quests?.[drownedQuestId]?.status !== 'completed';
}

export function enemyHighTide(encounter, enemy) {
  return Boolean(enemy.tide && (encounter.turn ?? 0) % 3 === 1);
}

function completeDrownedGate(save) {
  const {id, itemId} = drownedReward;
  return {
    ...save, checkpointId: 'sunken-quay',
    inventory: hasFloodmarkCompass(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [drownedQuestId]: {status: 'completed'}},
  };
}

export function hasSummitStar(save) {
  return hasInventoryItem(save, summitReward);
}

export function canVisitSummitCamp(save) {
  return save.checkpointId === 'kiln-outpost' && hasRidgeCrest(save);
}

export function canRestAtSummit(save) {
  return save.checkpointId === 'summit-camp' && save.party.some(member => member.hp < maxHealth(member));
}

export function restAtSummit(save) {
  return canRestAtSummit(save) ? restorePartyHealth(save) : save;
}

export function canEnterSummit(save) {
  return save.checkpointId === 'summit-camp' && hasRidgeCrest(save) && save.party[0]?.hp > 0 &&
    save.quests?.[summitQuestId]?.status !== 'completed';
}

export function enemyWard(encounter, enemy) {
  if (!enemy.ward) return null;
  return (encounter.turn ?? 0) % 2 === 0 ? 'strike' : 'ability';
}

function secureSummit(save) {
  const {id, itemId} = summitReward;
  return {
    ...save, checkpointId: 'summit-camp',
    inventory: hasSummitStar(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [summitQuestId]: {status: 'completed'}},
  };
}

export function hasRidgeCrest(save) {
  return hasInventoryItem(save, spireReward);
}

export function canTravelFrostspire(save) {
  return save.checkpointId === 'kiln-outpost' && hasFoundryWrit(save) &&
    save.party[0]?.hp > 0 && save.quests?.[spireQuestId]?.status !== 'completed';
}

export function isEnemyEnraged(encounter, enemy) {
  return Boolean(enemy.enrage && encounter.enemyHp <= enemy.health / 2);
}

function secureFrostspire(save) {
  const {id, itemId} = spireReward;
  return {
    ...save, checkpointId: 'kiln-outpost',
    inventory: hasRidgeCrest(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [spireQuestId]: {status: 'completed'}},
  };
}

export const kilnLining = Object.freeze({id: 'kiln-heatguard-lining', itemId: 'heatguard-lining', name: 'Heatguard Lining'});
export const foundryReward = Object.freeze({id: 'foundry-passage-writ', itemId: 'frostspire-writ', name: 'Frostspire Passage Writ'});

function hasInventoryItem(save, item) {
  return Array.isArray(save.inventory) &&
    save.inventory.some(found => found?.id === item.id && found.itemId === item.itemId);
}

export function hasKilnLining(save) {
  return hasInventoryItem(save, kilnLining);
}

export function hasFoundryWrit(save) {
  return hasInventoryItem(save, foundryReward);
}

export function canVisitKilnOutpost(save) {
  return save.checkpointId === 'frost-shelter' && hasAshlandsChart(save);
}

export function canRestAtKiln(save) {
  return save.checkpointId === 'kiln-outpost' && save.party.some(member => member.hp < maxHealth(member));
}

export function restAtKiln(save) {
  return canRestAtKiln(save) ? restorePartyHealth(save) : save;
}

export function canSalvageKiln(save) {
  const supplies = save.citadel?.supplies ?? 0;
  return save.checkpointId === 'kiln-outpost' && !save.quests?.[salvageQuestId] &&
    Number.isSafeInteger(supplies) && supplies >= 0 && Number.isSafeInteger(supplies + 1);
}

export function salvageKiln(save) {
  if (!canSalvageKiln(save)) return save;
  return {
    ...save, citadel: {...save.citadel, supplies: (save.citadel?.supplies ?? 0) + 1},
    quests: {...save.quests, [salvageQuestId]: {status: 'completed'}},
  };
}

export function canForgeKilnLining(save) {
  const supplies = save.citadel?.supplies;
  const equipment = save.party[0]?.equipment;
  return save.checkpointId === 'kiln-outpost' && Array.isArray(save.inventory) && !hasKilnLining(save) &&
    Number.isSafeInteger(supplies) && supplies > 0 && !equipment?.lining &&
    (equipment == null || (typeof equipment === 'object' && !Array.isArray(equipment)));
}

export function forgeKilnLining(save) {
  if (!canForgeKilnLining(save)) return save;
  const [leader, ...companions] = save.party;
  const {id, itemId} = kilnLining;
  return {
    ...save,
    citadel: {...save.citadel, supplies: save.citadel.supplies - 1},
    inventory: [...save.inventory, {id, itemId}],
    party: [{...leader, equipment: {...leader.equipment, lining: id}}, ...companions],
  };
}

export function guardCooling(save) {
  return save.party[0]?.equipment?.lining === kilnLining.id && hasKilnLining(save) ? 3 : 2;
}

export function canEnterFoundry(save) {
  return save.checkpointId === 'kiln-outpost' && save.party[0]?.hp > 0 && Array.isArray(save.inventory) &&
    save.quests?.[foundryQuestId]?.status !== 'completed';
}

function secureFoundry(save) {
  const {id, itemId} = foundryReward;
  return {
    ...save, checkpointId: 'kiln-outpost',
    inventory: hasFoundryWrit(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [foundryQuestId]: {status: 'completed'}},
  };
}
export const ashlandsReward = Object.freeze({
  id: 'ashlands-crossing-reward', itemId: 'kiln-outpost-chart', name: 'Kiln Outpost Chart',
});

export function hasAshlandsChart(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === ashlandsReward.id);
}

export function canEnterAshlands(save) {
  return save.checkpointId === 'frost-shelter' && hasNorthpassKey(save) &&
    save.party[0]?.hp > 0 && save.quests?.[ashlandsQuestId]?.status !== 'completed';
}

function secureAshlandsCrossing(save) {
  const {id, itemId} = ashlandsReward;
  return {
    ...save, checkpointId: 'frost-shelter',
    inventory: hasAshlandsChart(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [ashlandsQuestId]: {status: 'completed'}},
  };
}

export function encounterHeat(encounter) {
  const heat = encounter.heat;
  return Number.isSafeInteger(heat) ? Math.max(0, Math.min(4, heat)) : 0;
}
export const northReward = Object.freeze({id: 'northpass-reward', itemId: 'northpass-key', name: 'Northpass Key'});

export function hasNorthpassKey(save) {
  return Array.isArray(save.inventory) && save.inventory.some(item => item?.id === northReward.id);
}

export function canTravelNorthernTrail(save) {
  return save.checkpointId === 'frost-shelter' && hasLitFrostSignal(save) &&
    save.party[0]?.hp > 0 && Array.isArray(save.inventory) &&
    save.quests?.[northQuestId]?.status !== 'completed';
}

function completeNorthernTrail(save) {
  const {id, itemId} = northReward;
  return {
    ...save, checkpointId: 'frost-shelter',
    inventory: hasNorthpassKey(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [northQuestId]: {status: 'completed'}},
  };
}
export const signalMirrors = new Map([
  ['mirror-lower', 'Lower'],
  ['mirror-ridge', 'Ridge'],
  ['mirror-summit', 'Summit'],
]);

export function frostSignalOrder(seed) {
  const variant = (Number.isSafeInteger(seed) ? seed >>> 0 : 0) % 6;
  const mirrors = [...signalMirrors.keys()];
  const first = mirrors.splice(Math.floor(variant / 2), 1)[0];
  return [first, mirrors[variant % 2], mirrors[1 - variant % 2]];
}

export function frostSignalProgress(save) {
  const signal = save.quests?.[signalQuestId];
  const count = signal?.aligned;
  return {
    aligned: Number.isSafeInteger(count) && count >= 0 && count < signalMirrors.size ? count : 0,
    reset: signal?.reset === true,
  };
}

export function hasLitFrostSignal(save) {
  return save.quests?.[signalQuestId]?.status === 'completed';
}

export function canVisitFrostSignal(save) {
  return save.checkpointId === 'frost-shelter' && hasCacheLens(save) && !hasLitFrostSignal(save);
}

function alignFrostMirror(save, action) {
  if (save.checkpointId !== 'frost-signal' || !hasCacheLens(save) || hasLitFrostSignal(save)) return save;
  const order = frostSignalOrder(save.seed);
  const {aligned} = frostSignalProgress(save);
  const correct = order[aligned] === action;
  const next = correct ? aligned + 1 : 0;
  const complete = next === order.length;
  const signal = complete ? {status: 'completed', aligned: next} : {status: 'active', aligned: next, reset: !correct};
  return {
    ...save, checkpointId: complete ? 'frost-shelter' : 'frost-signal',
    quests: {...save.quests, [signalQuestId]: signal},
  };
}

export function rimeCacheRoute(save) {
  const quest = save.quests?.[cacheQuestId];
  return quest?.status === 'completed' ? quest.route : undefined;
}

export function canApproachRimeCache(save) {
  return save.checkpointId === 'frost-shelter' && hasRescuedWhitepinePatrol(save) &&
    Array.isArray(save.inventory) && !hasCacheLens(save) &&
    save.quests?.[cacheQuestId]?.status !== 'completed' && save.party[0]?.hp > 0;
}

export function canScoutRimeCache(save) {
  return canApproachRimeCache(save) && save.party.some(member => member.id === 'sable' && member.hp > 0);
}

function recoverRimeCache(save, route) {
  const {id, itemId} = cacheLens;
  return {
    ...save, checkpointId: 'frost-shelter',
    inventory: hasCacheLens(save) ? save.inventory : [...save.inventory, {id, itemId}],
    quests: {...save.quests, [cacheQuestId]: {status: 'completed', route}},
  };
}

export function hasRescuedWhitepinePatrol(save) {
  return save.quests?.[hollowQuestId]?.status === 'completed';
}

export function canEnterWhitepineHollow(save) {
  return save.checkpointId === 'frost-shelter' && hasFrostReward(save) &&
    save.party[0]?.hp > 0 && !hasRescuedWhitepinePatrol(save);
}

function rescueWhitepinePatrol(save) {
  return {
    ...save,
    checkpointId: 'frost-shelter',
    quests: {...save.quests, [hollowQuestId]: {status: 'completed'}},
  };
}
export const frostMantle = Object.freeze({
  id: 'frostwood-ranger-mantle', itemId: 'frostwoven-mantle', name: 'Frostwoven Mantle', coldResistance: 2,
});

export function canVisitFrostShelter(save) {
  return save.checkpointId === 'frost-cleared' && hasFrostReward(save);
}

export function hasFrostMantle(save) {
  return Array.isArray(save.inventory) &&
    save.inventory.some(item => item?.id === frostMantle.id && item.itemId === frostMantle.itemId);
}

export function canEquipFrostMantle(save) {
  const equipment = save.party[0]?.equipment;
  return save.checkpointId === 'frost-shelter' && hasFrostReward(save) &&
    !hasFrostMantle(save) && !equipment?.mantle &&
    (equipment == null || (typeof equipment === 'object' && !Array.isArray(equipment)));
}

export function equipFrostMantle(save) {
  if (!canEquipFrostMantle(save)) return save;
  const [leader, ...companions] = save.party;
  const {id, itemId} = frostMantle;
  return {
    ...save,
    inventory: [...save.inventory, {id, itemId}],
    party: [{...leader, equipment: {...leader.equipment, mantle: id}}, ...companions],
  };
}

export function canRestAtFrostShelter(save) {
  return save.checkpointId === 'frost-shelter' &&
    save.party.some(member => member.hp < maxHealth(member));
}

export function restAtFrostShelter(save) {
  if (!canRestAtFrostShelter(save)) return save;
  return restorePartyHealth(save);
}

export function frostAttackBonus(encounter, enemy, save) {
  if (!enemy.frost) return 0;
  const cold = Math.min(3, Math.floor((encounter.turn ?? 0) / 2));
  const protectedLeader = save?.party[0]?.equipment?.mantle === frostMantle.id && hasFrostMantle(save);
  return protectedLeader ? Math.max(0, cold - frostMantle.coldResistance) : cold;
}

export function hasMarchesBridge(save) {
  return save.citadel?.marchesBridge === 1;
}

export function canRepairMarchesBridge(save) {
  const supplies = save.citadel?.supplies;
  return save.checkpointId === 'marches-cleared' && !hasMarchesBridge(save) &&
    Number.isSafeInteger(supplies) && supplies >= 1;
}

export function repairMarchesBridge(save) {
  if (!canRepairMarchesBridge(save)) return save;
  return {...save, citadel: {...save.citadel, supplies: save.citadel.supplies - 1, marchesBridge: 1}};
}

export function canEnterWatchtower(save) {
  return save.checkpointId === 'marches-cleared' && hasMarchesBridge(save) && save.party[0]?.hp > 0 &&
    save.quests?.[watchQuestId]?.status !== 'completed';
}

function secureWatchtower(save) {
  return {
    ...save,
    citadel: {...save.citadel, watchtowerSecured: true},
    quests: {...save.quests, [watchQuestId]: {status: 'completed'}},
  };
}

export function awakeningAction(save, action) {
  if (action === 'use-archive-culvert') return useArchiveCulvert(save);
  if (action === 'claim-archive-supply') return claimArchiveSupply(save);
  if (action === 'enter-sluice' && canEnterSluiceworks(save)) {
    return {...save, checkpointId: 'sluice-encounter',
      encounter: {enemyHp: sluiceEnemy.health, abilityUses: startingAbilityUses, turn: 0}};
  }
  if (action === 'retreat-sluice' && save.checkpointId === 'sluice-defeated') {
    return {...save, checkpointId: 'drowned-archive'};
  }
  if (action === 'visit-archive') return visitDrownedArchive(save);
  if (action === 'leave-archive') return leaveDrownedArchive(save);
  if (action === 'travel-sunken' && canTravelSunkenQuay(save)) {
    return {...save, chapterId: 'sunken', checkpointId: 'sunken-quay',
      quests: {...save.quests, 'sunken-quay': {status: 'discovered'}}};
  }
  if (action === 'leave-sunken' && save.checkpointId === 'sunken-quay') return {...save, checkpointId: 'summit-camp'};
  if (action === 'check-tidegate' && save.checkpointId === 'sunken-quay' && !hasOpenedTidegate(save)) {
    return {...save, checkpointId: 'sunken-tidegate'};
  }
  if (save.checkpointId === 'sunken-tidegate' && !hasOpenedTidegate(save)) {
    if (action === 'wait-tide') {
      return {...save, quests: {...save.quests, [tidegateQuestId]: {status: 'active', step: (tideStep(save) + 1) % tidePhases.length}}};
    }
    if (action === 'open-tidegate' && sunkenTide(save) === 'low') {
      return {...save, checkpointId: 'sunken-quay', quests: {...save.quests, [tidegateQuestId]: {status: 'completed'}}};
    }
    if (action === 'leave-tidegate') return {...save, checkpointId: 'sunken-quay'};
  }
  if (action === 'enter-drowned' && canEnterDrownedGate(save)) {
    return {
      ...save, checkpointId: 'drowned-encounter',
      encounter: {enemyHp: drownedEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [drownedQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-drowned' && save.checkpointId === 'drowned-defeated') return {...save, checkpointId: 'sunken-quay'};
  if (action === 'visit-summit' && canVisitSummitCamp(save)) {
    return {...save, checkpointId: 'summit-camp', quests: {...save.quests, 'summit-camp': {status: 'discovered'}}};
  }
  if (action === 'leave-summit' && save.checkpointId === 'summit-camp') return {...save, checkpointId: 'kiln-outpost'};
  if (action === 'retreat-summit' && save.checkpointId === 'summit-defeated') return {...save, checkpointId: 'summit-camp'};
  if (action === 'enter-summit' && canEnterSummit(save)) {
    return {
      ...save, checkpointId: 'summit-encounter',
      encounter: {enemyHp: summitEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [summitQuestId]: {status: 'active'}},
    };
  }
  if (action === 'travel-spire' && canTravelFrostspire(save)) {
    return {
      ...save, chapterId: 'frostspire', checkpointId: 'spire-encounter',
      encounter: {enemyHp: spireEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [spireQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-spire' && save.checkpointId === 'spire-defeated') {
    return {...save, checkpointId: 'kiln-outpost'};
  }
  if (action === 'visit-kiln' && canVisitKilnOutpost(save)) {
    return {...save, checkpointId: 'kiln-outpost', quests: {...save.quests, 'kiln-outpost': {status: 'discovered'}}};
  }
  if (action === 'leave-kiln' && save.checkpointId === 'kiln-outpost') return {...save, checkpointId: 'frost-shelter'};
  if (action === 'enter-foundry' && canEnterFoundry(save)) {
    return {
      ...save, checkpointId: 'foundry-encounter',
      encounter: {enemyHp: foundryEnemy.health, abilityUses: startingAbilityUses, turn: 0, heat: 0},
      quests: {...save.quests, [foundryQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-foundry' && save.checkpointId === 'foundry-defeated') {
    return {...save, checkpointId: 'kiln-outpost'};
  }
  if (action === 'travel-ashlands' && canEnterAshlands(save)) {
    return {
      ...save, chapterId: 'ashlands', checkpointId: 'ashlands-encounter',
      encounter: {enemyHp: ashlandsEnemy.health, abilityUses: startingAbilityUses, turn: 0, heat: 0},
      quests: {...save.quests, [ashlandsQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-ashlands' && save.checkpointId === 'ashlands-defeated') {
    return {...save, checkpointId: 'frost-shelter'};
  }
  if (action === 'travel-north' && canTravelNorthernTrail(save)) {
    return {
      ...save, checkpointId: 'north-encounter',
      encounter: {enemyHp: northEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [northQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-north' && save.checkpointId === 'north-defeated') {
    return {...save, checkpointId: 'frost-shelter'};
  }
  if (action === 'visit-signal' && canVisitFrostSignal(save)) {
    return {...save, checkpointId: 'frost-signal'};
  }
  if (action === 'leave-signal' && save.checkpointId === 'frost-signal') {
    return {...save, checkpointId: 'frost-shelter'};
  }
  if (signalMirrors.has(action)) return alignFrostMirror(save, action);
  if (action === 'scout-cache' && canScoutRimeCache(save)) return recoverRimeCache(save, 'scouted');
  if (action === 'fight-cache' && canApproachRimeCache(save)) {
    return {
      ...save, checkpointId: 'cache-encounter',
      encounter: {enemyHp: cacheEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [cacheQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-cache' && save.checkpointId === 'cache-defeated') {
    return {...save, checkpointId: 'frost-shelter'};
  }
  if (action === 'enter-hollow' && canEnterWhitepineHollow(save)) {
    return {
      ...save,
      checkpointId: 'hollow-encounter',
      encounter: {enemyHp: hollowEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [hollowQuestId]: {status: 'active'}},
    };
  }
  if (action === 'retreat-hollow' && save.checkpointId === 'hollow-defeated') {
    return {...save, checkpointId: 'frost-shelter'};
  }
  if (action === 'visit-frost-shelter' && canVisitFrostShelter(save)) {
    return {...save, checkpointId: 'frost-shelter',
      quests: {...save.quests, [frostShelterQuestId]: {status: 'discovered'}}};
  }
  if (action === 'leave-frost-shelter' && save.checkpointId === 'frost-shelter') {
    return {...save, checkpointId: 'frost-cleared'};
  }
  if (action === 'travel-frost' && canTravelToFrostwood(save)) {
    return {
      ...save,
      chapterId: 'frostwood',
      checkpointId: 'frost-encounter',
      encounter: {enemyHp: frostEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [frostQuestId]: {status: 'active'}},
    };
  }
  if (save.checkpointId === 'frost-defeated' && action === 'retreat-frost') {
    return {...save, checkpointId: 'watch-cleared'};
  }
  if (action === 'enter-watch' && canEnterWatchtower(save)) {
    return {
      ...save,
      checkpointId: 'watch-encounter',
      encounter: {enemyHp: watchEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [watchQuestId]: {status: 'active'}},
    };
  }
  if (['scout-marches', 'return-marches', 'recover-marches'].includes(action) || marchesRoutes.has(action)) {
    return marchesAction(save, action);
  }
  if (save.checkpointId === 'watch-defeated' && action === 'retreat-watch') {
    return {...save, checkpointId: 'marches-cleared'};
  }
  const [leader, ...companions] = save.party;
  const startingClass = classes.get(leader.classId);
  const checkpoint = save.checkpointId;
  if (checkpoint === 'awakening-cleared' && action === 'claim-reward') return grantSentinelReward(save);

  if (checkpoint === 'cinder-defeated' && action === 'retreat-cinder') {
    return {...save, checkpointId: 'stormvault-cleared'};
  }

  if (checkpoint === 'ash-defeated' && action === 'retreat-ash') {
    return {...save, checkpointId: 'cinder-cleared'};
  }

  if (action === 'enter-ash' && canEnterAshGate(save)) {
    return {
      ...save,
      checkpointId: 'ash-encounter',
      encounter: {enemyHp: ashEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [ashQuestId]: {status: 'active'}},
    };
  }

  const enteringVault = action === 'enter-stormvault' && canEnterStormvault(save);
  if (action === 'enter-cinder' && canEnterCinderPass(save)) {
    return {
      ...save,
      checkpointId: 'cinder-encounter',
      encounter: {enemyHp: cinderEnemy.health, abilityUses: startingAbilityUses, turn: 0},
      quests: {...save.quests, [cinderQuestId]: {status: 'active'}},
    };
  }

  const area = enteringVault ? 'stormvault' : checkpoint?.split('-')[0];
  const enemy = campaignEnemies.get(area);
  if (!enemy) return save;
  if (enteringVault || (checkpoint === 'awakening-start' && action === 'enter') ||
      (['awakening', 'stormvault'].includes(area) && checkpoint === area + '-defeated' && action === 'retry')) {
    return {
      ...save,
      checkpointId: area + '-encounter',
      party: [{...leader, hp: maxHealth(leader)}, ...companions],
      encounter: {enemyHp: enemy.health, abilityUses: startingAbilityUses, turn: 0},
    };
  }

  if (checkpoint !== area + '-encounter' || !['strike', 'ability', 'guard'].includes(action)) return save;

  const usingAbility = action === 'ability';
  const guarding = action === 'guard';
  const turn = save.encounter.turn ?? 0;
  const charged = isEnemyCharging(save.encounter, enemy);
  const remainingUses = save.encounter.abilityUses ?? startingAbilityUses;
  if (usingAbility && remainingUses === 0) return save;
  const abilityUses = remainingUses - Number(usingAbility);
  const support = companions.filter(member => member.hp > 0);
  const focus = support.filter(member => member.order === 'focus')
    .reduce((damage, member) => damage + (classes.get(member.classId).focus ?? 2), 0);
  const protection = support.filter(member => member.order === 'defend').length * 2;
  const enraged = isEnemyEnraged(save.encounter, enemy);
  const armor = save.encounter.exposed === true || enraged ? 0 : (enemy.armor ?? 0);
  const adaptation = save.encounter.lastAttack === action ? (enemy.adaptation ?? 0) : 0;
  const ward = enemyWard(save.encounter, enemy) === action ? enemy.ward : 0;
  const surge = enemyHighTide(save.encounter, enemy) ? 4 : 0;
  const damage = guarding ? 0 : Math.max(1, focus + leaderAttackPower(save) +
    (usingAbility ? startingClass.bonus : 0) - armor - adaptation - ward - surge);
  const enemyHp = Math.max(0, save.encounter.enemyHp - damage);
  if (enemyHp === 0) {
    const party = save.party.map(member => {
      const xp = member.xp + victoryXp;
      const level = Math.max(member.level, 1 + Math.floor(xp / victoryXp));
      return {...member, xp, level, hp: member.hp + (level - member.level) * healthPerLevel};
    });
    const cleared = {
      ...save,
      checkpointId: area + '-cleared',
      encounter: {enemyHp, damage, retaliation: 0, abilityUses},
      party,
    };
    if (area === 'sluice') return {...cleared, checkpointId: 'drowned-archive',
      quests: {...save.quests, 'archive-sluice': {status: 'completed'}}};
    if (area === 'drowned') return completeDrownedGate(cleared);
    if (area === 'summit') return secureSummit(cleared);
    if (area === 'spire') return secureFrostspire(cleared);
    if (area === 'foundry') return secureFoundry(cleared);
    if (area === 'ashlands') return secureAshlandsCrossing(cleared);
    if (area === 'north') return completeNorthernTrail(cleared);
    if (area === 'cache') return recoverRimeCache(cleared, 'fought');
    if (area === 'hollow') return rescueWhitepinePatrol(cleared);
    if (area === 'frost') return completeFrostTrail(cleared);
    if (area === 'watch') return secureWatchtower(cleared);
    if (area === 'ash') return completeAshGate(cleared);
    if (area === 'cinder') return completeCinderPass(cleared);
    if (area === 'stormvault') return completeStormvault(cleared);
    return grantSentinelReward(cleared);
  }

  const heat = enemy.heat ? encounterHeat(save.encounter) : 0;
  const retainedHeat = guarding && heat > 0 ? Math.max(0, heat - guardCooling(save)) : heat;
  const attackPower = enemy.power + (charged ? 4 : 0) + frostAttackBonus(save.encounter, enemy, save) +
    retainedHeat + (enraged ? enemy.enrage : 0) + surge;
  const mitigation = protection + (usingAbility ? startingClass.ward : 0) + (guarding ? 6 : 0);
  const retaliation = Math.max(0, Math.max(1, attackPower - startingClass.guard) - mitigation);
  const hp = Math.max(0, leader.hp - retaliation);
  const encounter = {enemyHp, damage, retaliation, abilityUses, turn: turn + 1};
  if (enemy.armor && charged && guarding && !enraged) encounter.exposed = true;
  if (enemy.adaptation && !guarding) encounter.lastAttack = action;
  if (enemy.heat) encounter.heat = guarding ? retainedHeat : Math.min(4, heat + 1);
  if (enemy.drainsAbility && charged && !guarding && abilityUses > 0) {
    encounter.abilityUses -= 1;
    encounter.drained = true;
  }
  return {
    ...save,
    checkpointId: hp === 0 ? area + '-defeated' : checkpoint,
    encounter,
    party: [{...leader, hp}, ...companions],
  };
}
