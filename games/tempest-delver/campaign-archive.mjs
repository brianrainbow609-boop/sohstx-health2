export const archiveWidth = 4;
export const archiveTiles = Object.freeze([
  'Quay stair', 'Map gallery', null, null,
  'Watch room', 'Stone landing', 'Silt hall', null,
  'Lower landing', 'Archive hall', 'Vault door', null,
  null, null, 'Record room', 'Archive vault',
]);
const vault = archiveTiles.length - 1;
const archiveQuest = 'drowned-archive';
export const drownedReward = Object.freeze({id: 'sunken-floodmark-compass', itemId: 'floodmark-compass', name: 'Floodmark Compass'});
export const archiveCodex = Object.freeze({id: 'drowned-archive-codex', itemId: 'tidebound-codex', name: 'Tidebound Codex'});

const waypoints = new Map([
  ['frost-shelter', {name: 'Ranger Shelter', quest: 'frostwood-shelter'}],
  ['kiln-outpost', {name: 'Kiln Outpost', quest: 'kiln-outpost'}],
  ['summit-camp', {name: 'Upper Frostspire Camp', quest: 'summit-camp'}],
  ['sunken-quay', {name: 'Sunken Quay', quest: 'sunken-quay'}],
]);

export function availableWaypoints(save) {
  if (!waypoints.has(save.checkpointId) || !archiveCompleted(save) || !Array.isArray(save.inventory) ||
      !save.inventory.some(item => item?.id === archiveCodex.id && item.itemId === archiveCodex.itemId)) return [];
  return [...waypoints].filter(([id, destination]) => id !== save.checkpointId &&
    save.quests?.[destination.quest]?.status === 'discovered');
}

export function travelToWaypoint(save, destination) {
  if (!availableWaypoints(save).some(([id]) => id === destination)) return save;
  return {...save, checkpointId: destination};
}

export function canVisitDrownedArchive(save) {
  return save.checkpointId === 'sunken-quay' && Array.isArray(save.inventory) &&
    save.inventory.some(item => item?.id === drownedReward.id && item.itemId === drownedReward.itemId);
}

export function archivePosition(save) {
  const position = save.quests?.[archiveQuest]?.position;
  return Number.isSafeInteger(position) && archiveTiles[position] ? position : 0;
}

export function archiveCompleted(save) {
  return save.quests?.[archiveQuest]?.status === 'completed';
}

export function visitDrownedArchive(save) {
  if (!canVisitDrownedArchive(save)) return save;
  const current = save.quests?.[archiveQuest];
  return {...save, checkpointId: 'drowned-archive', quests: {
    ...save.quests, [archiveQuest]: current ?? {status: 'active', position: 0},
  }};
}

export function leaveDrownedArchive(save) {
  return save.checkpointId === 'drowned-archive' ? {...save, checkpointId: 'sunken-quay'} : save;
}

export function canMoveInArchive(save, target) {
  if (save.checkpointId !== 'drowned-archive' || !Number.isSafeInteger(target) || !archiveTiles[target]) return false;
  const position = archivePosition(save);
  const rowDistance = Math.abs(Math.floor(position / archiveWidth) - Math.floor(target / archiveWidth));
  return rowDistance + Math.abs(position % archiveWidth - target % archiveWidth) === 1;
}

export function moveInArchive(save, target) {
  if (!canMoveInArchive(save, target)) return save;
  const recovered = archiveCompleted(save);
  const reachedVault = target === vault;
  const {id, itemId} = archiveCodex;
  const inventory = save.inventory ?? [];
  return {
    ...save,
    inventory: reachedVault && !recovered && !inventory.some(item => item?.id === id)
      ? [...inventory, {id, itemId}] : inventory,
    quests: {...save.quests, [archiveQuest]: {position: target, status: recovered || reachedVault ? 'completed' : 'active'}},
  };
}
