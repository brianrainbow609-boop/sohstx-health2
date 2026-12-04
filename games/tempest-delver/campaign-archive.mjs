export const archiveWidth = 4;
export const archiveTiles = Object.freeze([
  'Quay stair', 'Map gallery', null, null,
  'Watch room', 'Stone landing', 'Silt hall', null,
  'Lower landing', 'Archive hall', 'Vault door', null,
  null, null, 'Record room', 'Archive vault',
]);
const drainedTiles = new Map([[11, 'Pump landing'], [7, 'Dry service tunnel'], [3, 'Supply cache']]);
const supplyCache = 3;
const culvertQuest = 'archive-culvert';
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

export const sluiceDrained = save => save.quests?.['archive-sluice']?.status === 'completed';
export const archiveSupplyClaimed = save => save.quests?.['archive-supply']?.status === 'completed';

export function archiveTileName(save, index) {
  return archiveTiles[index] ?? (sluiceDrained(save) ? drainedTiles.get(index) : undefined);
}

export function canEnterSluiceworks(save) {
  return save.checkpointId === 'drowned-archive' && archivePosition(save) === vault &&
    archiveCompleted(save) && !sluiceDrained(save) && save.party[0]?.hp > 0;
}

export function canClaimArchiveSupply(save) {
  return save.checkpointId === 'drowned-archive' && archivePosition(save) === supplyCache &&
    sluiceDrained(save) && !archiveSupplyClaimed(save);
}

export function claimArchiveSupply(save) {
  if (!canClaimArchiveSupply(save)) return save;
  return {...save, citadel: {...save.citadel, supplies: (save.citadel?.supplies ?? 0) + 1},
    quests: {...save.quests, 'archive-supply': {status: 'completed'}}};
}

export function canUseArchiveCulvert(save) {
  return sluiceDrained(save) && (
    (save.checkpointId === 'drowned-archive' && archivePosition(save) === supplyCache) ||
    (save.checkpointId === 'sunken-quay' && save.quests?.[culvertQuest]?.status === 'opened')
  );
}

export function useArchiveCulvert(save) {
  if (!canUseArchiveCulvert(save)) return save;
  if (save.checkpointId === 'sunken-quay') {
    return {...save, checkpointId: 'drowned-archive', quests: {
      ...save.quests, [archiveQuest]: {...save.quests[archiveQuest], position: supplyCache},
    }};
  }
  return {...save, checkpointId: 'sunken-quay', quests: {
    ...save.quests, [culvertQuest]: {status: 'opened'},
  }};
}

export function archivePosition(save) {
  const position = save.quests?.[archiveQuest]?.position;
  return Number.isSafeInteger(position) && archiveTileName(save, position) ? position : 0;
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
  if (save.checkpointId !== 'drowned-archive' || !Number.isSafeInteger(target) || !archiveTileName(save, target)) return false;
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
