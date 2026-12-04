import {
  awakeningAction, canClaimSentinelReward, canEnterStormvault, canRecruit, canTradeForStormvaultMap, classes,
  citadelReward, createLeader, hasCitadelReward, hasSentinelReward, hasStormvaultMap,
  isEnemyCharging, maxHealth,
  partyOrders, recruitCompanion, recruits, sentinelReward, setPartyOrder, startingAbilityUses,
  buildCitadelInfirmary, campaignEnemies, canBuildCitadelInfirmary, canEnterCinderPass,
  canRestAtCitadel, cinderReward, hasCinderReward, hasCitadelInfirmary,
  ashReward, canEnterAshGate, canScoutMarches, canTakeMarchesRoute, hasAshReward, marchesRoutes,
  canForgeEmberEdge, emberEdge, forgeEmberEdge, hasEmberEdge, leaderAttackPower,
  canTravelToFrostwood, frostAttackBonus, frostReward, hasFrostReward,
  canEquipFrostMantle, canRestAtFrostShelter, canVisitFrostShelter, equipFrostMantle,
  frostMantle, hasFrostMantle, restAtFrostShelter,
  canEnterWhitepineHollow, hasRescuedWhitepinePatrol,
  activateReserve, canManageReserves, moveCompanionToReserve,
  cacheLens, canApproachRimeCache, canScoutRimeCache, hasCacheLens, rimeCacheRoute,
  canVisitFrostSignal, frostSignalOrder, frostSignalProgress, hasLitFrostSignal, signalMirrors,
  canTravelNorthernTrail, hasNorthpassKey, northReward,
  ashlandsReward, canEnterAshlands, encounterHeat, hasAshlandsChart,
  canEnterFoundry, canForgeKilnLining, canRestAtKiln, canSalvageKiln, canVisitKilnOutpost,
  forgeKilnLining, foundryReward, guardCooling, hasFoundryWrit, hasKilnLining, kilnLining, restAtKiln, salvageKiln,
  canTravelFrostspire, hasRidgeCrest, isEnemyEnraged, spireReward,
  canEnterSummit, canRestAtSummit, canVisitSummitCamp, enemyWard, hasSummitStar, restAtSummit, summitReward,
  canEnterDrownedGate, canRestAtSunkenQuay, canTravelSunkenQuay, drownedReward, enemyHighTide,
  hasFloodmarkCompass, hasOpenedTidegate, restAtSunkenQuay, sunkenTide,
  canEnterWatchtower, canRepairMarchesBridge, hasMarchesBridge, repairMarchesBridge,
  restAtCitadel, tradeForStormvaultMap,
} from './campaign-model.mjs?v=37';
import { campaignRosterProblem, campaignSchemaVersion, maxCampaignBackupBytes, parseCampaignBackup } from './campaign-backup.mjs?v=37';
import {
  archiveCodex, archiveCompleted, archivePosition, archiveTiles, archiveWidth, availableWaypoints,
  archiveTileName, archiveSupplyClaimed, canClaimArchiveSupply, canEnterSluiceworks, sluiceDrained,
  canMoveInArchive, canUseArchiveCulvert, canVisitDrownedArchive, moveInArchive, travelToWaypoint,
} from './campaign-archive.mjs?v=37';

const campaignPanel = document.getElementById('campaign');
function openCampaignFromLink() {
  campaignPanel.open = true;
}
document.querySelector('.campaign-launch').addEventListener('click', openCampaignFromLink);
window.addEventListener('hashchange', () => {
  if (location.hash === '#campaign') openCampaignFromLink();
});
if (location.hash === '#campaign') openCampaignFromLink();

const key = 'sohstx.tempest-delver.campaign';
const schemaVersion = campaignSchemaVersion;
const form = document.getElementById('campaign-start');
const classPicker = document.getElementById('campaign-class');
const status = document.getElementById('campaign-status');
const encounter = document.getElementById('campaign-encounter');
const report = document.getElementById('campaign-report');
const reward = document.getElementById('campaign-reward');
const vendor = document.getElementById('campaign-vendor');
const vendorStatus = document.getElementById('campaign-vendor-status');
const trade = document.getElementById('campaign-trade');
trade.addEventListener('click', () => updateCampaign(tradeForStormvaultMap));
const citadel = document.getElementById('campaign-citadel');
const citadelStatus = document.getElementById('campaign-citadel-status');
const build = document.getElementById('campaign-build-infirmary');
const rest = document.getElementById('campaign-rest');
build.addEventListener('click', () => updateCampaign(buildCitadelInfirmary));
rest.addEventListener('click', () => updateCampaign(restAtCitadel));
const forge = document.getElementById('campaign-forge');
const equipment = document.getElementById('campaign-equipment');
forge.addEventListener('click', () => updateCampaign(forgeEmberEdge));
const bridge = document.getElementById('campaign-bridge');
bridge.addEventListener('click', () => updateCampaign(repairMarchesBridge));
const shelter = document.getElementById('campaign-frost-shelter');
const shelterStatus = document.getElementById('campaign-frost-shelter-status');
const shelterRest = document.getElementById('campaign-frost-rest');
const outfit = document.getElementById('campaign-frost-outfit');
shelterRest.addEventListener('click', () => updateCampaign(restAtFrostShelter));
outfit.addEventListener('click', () => updateCampaign(equipFrostMantle));
const kiln = document.getElementById('campaign-kiln');
const kilnStatus = document.getElementById('campaign-kiln-status');
const kilnRest = document.getElementById('campaign-kiln-rest');
const kilnSalvage = document.getElementById('campaign-kiln-salvage');
const kilnForge = document.getElementById('campaign-kiln-forge');
const journal = document.getElementById('campaign-journal');
const journalList = document.getElementById('campaign-journal-list');
const summitCamp = document.getElementById('campaign-summit');
const summitRest = document.getElementById('campaign-summit-rest');
summitRest.addEventListener('click', () => updateCampaign(restAtSummit));
const sunkenQuay = document.getElementById('campaign-quay');
const quayRest = document.getElementById('campaign-quay-rest');
quayRest.addEventListener('click', () => updateCampaign(restAtSunkenQuay));
const archive = document.getElementById('campaign-archive');
const waypointPanel = document.getElementById('campaign-waypoints');
const waypointList = document.getElementById('campaign-waypoint-list');
const culvertButton = campaignPanel.querySelector('button[value="use-archive-culvert"]');
const archiveGrid = document.getElementById('campaign-archive-grid');
const archiveButtons = archiveTiles.map((name, index) => {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.textContent = name ?? 'Flooded';
  if (!name) tile.className = 'archive-flooded';
  tile.addEventListener('click', () => {
    archiveGrid.focus({preventScroll: true});
    updateCampaign(save => moveInArchive(save, index));
  });
  archiveGrid.append(tile);
  return tile;
});
const archiveDirections = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -archiveWidth, ArrowDown: archiveWidth};
archiveGrid.addEventListener('keydown', event => {
  const direction = archiveDirections[event.key];
  if (!direction) return;
  event.preventDefault();
  event.stopPropagation();
  updateCampaign(save => moveInArchive(save, archivePosition(save) + direction));
});
kilnRest.addEventListener('click', () => updateCampaign(restAtKiln));
kilnSalvage.addEventListener('click', () => updateCampaign(salvageKiln));
kilnForge.addEventListener('click', () => updateCampaign(forgeKilnLining));
const actions = [...encounter.querySelectorAll('button')];
const ability = actions.find(button => button.value === 'ability');
const partyPanel = document.getElementById('campaign-party');
const partySize = document.getElementById('campaign-party-size');
const leaderStats = document.getElementById('campaign-leader-stats');
const leaderGear = document.getElementById('campaign-leader-gear');
const roster = document.getElementById('campaign-roster');
const recruitControls = new Map();
const backupFile = document.getElementById('campaign-backup-file');
const exportBackup = document.getElementById('campaign-backup-export');
const applyBackup = document.getElementById('campaign-backup-apply');
const backupStatus = document.getElementById('campaign-backup-status');
let rawSave;
let pendingBackup;
let fileSelection = 0;

for (const [id, {name, classId}] of recruits) {
  const row = document.createElement('li');
  const title = document.createElement('span');
  const recruit = document.createElement('button');
  recruit.type = 'button';
  recruit.textContent = 'Recruit ' + name + ' · ' + classes.get(classId).name;
  recruit.addEventListener('click', () => updateCampaign(save => recruitCompanion(save, id)));
  const orderLabel = document.createElement('label');
  orderLabel.append(name + ' order ');
  const order = document.createElement('select');
  for (const [value, label] of partyOrders) order.add(new Option(label, value));
  order.addEventListener('change', () => updateCampaign(save => setPartyOrder(save, id, order.value)));
  orderLabel.append(order);
  const reserve = document.createElement('button');
  reserve.type = 'button';
  reserve.textContent = 'Reserve ' + name;
  reserve.addEventListener('click', () => updateCampaign(save => moveCompanionToReserve(save, id)));
  const activate = document.createElement('button');
  activate.type = 'button';
  activate.textContent = 'Activate ' + name;
  activate.addEventListener('click', () => updateCampaign(save => activateReserve(save, id)));
  row.append(title, recruit, orderLabel, reserve, activate);
  roster.append(row);
  recruitControls.set(id, {row, title, recruit, orderLabel, order, reserve, activate});
}

function renderParty(save) {
  const [leader] = save.party;
  leaderStats.textContent = 'Leader HP ' + leader.hp + '/' + maxHealth(leader) +
    ' | Strike power ' + leaderAttackPower(save);
  const equipment = leader.equipment;
  const equipped = [];
  if (equipment?.weapon === emberEdge.id && hasEmberEdge(save)) equipped.push(emberEdge.name);
  if (equipment?.mantle === frostMantle.id && hasFrostMantle(save)) equipped.push(frostMantle.name);
  if (equipment?.lining === kilnLining.id && hasKilnLining(save)) equipped.push(kilnLining.name);
  leaderGear.hidden = equipped.length === 0;
  leaderGear.textContent = 'Equipped: ' + equipped.join(', ');
  partySize.textContent = save.party.length + ' of 4 party members, including your leader';
  const canManage = canManageReserves(save);
  for (const [id, {row, title, recruit, orderLabel, order, reserve, activate}] of recruitControls) {
    const member = save.party.find(candidate => candidate.id === id);
    const waiting = save.reserves?.find(candidate => candidate.id === id);
    const rosterMember = member ?? waiting;
    const available = canRecruit(save, id);
    row.hidden = !rosterMember && !available;
    recruit.hidden = !available;
    title.hidden = !rosterMember;
    orderLabel.hidden = !member;
    reserve.hidden = !canManage || !member;
    activate.hidden = !canManage || !waiting;
    activate.disabled = save.party.length >= 4;
    if (rosterMember) {
      const {name, classId} = recruits.get(id);
      title.textContent = name + ' · ' + classes.get(classId).name + ' · Level ' + rosterMember.level + (waiting ? ' (reserve)' : '') +
        ' | HP ' + rosterMember.hp + '/' + maxHealth(rosterMember);
      if (member) order.value = member.order;
    }
  }
  partyPanel.hidden = false;
}

for (const [id, {name, health, power, guard, recruitOnly}] of classes) {
  if (recruitOnly) continue;
  classPicker.add(new Option(name + ' · HP ' + health + ' · Power ' + power + ' · Guard ' + guard, id));
}

function renderJournal(save) {
  const complete = id => save.quests?.[id]?.status === 'completed';
  const objectives = [
    ['Defeat the Stormbound Sentinel', save.party[0].xp >= 20 || ['awakening-cleared', 'stormvault-encounter', 'stormvault-defeated', 'stormvault-cleared'].includes(save.checkpointId)],
    ['Trade for the Stormvault Map', hasStormvaultMap(save)],
    ['Clear Stormvault', complete('awakening-stormvault')],
    ['Build the Citadel infirmary', hasCitadelInfirmary(save)],
    ['Scout Cinder Pass', complete('cinder-pass')],
    ['Forge Ember Edge', hasEmberEdge(save)],
    ['Secure Ash Gate', complete('ash-gate')],
    ['Scout the Ember Marches', complete('ember-marches')],
    ['Repair the Marches bridge', hasMarchesBridge(save)],
    ['Light the watchtower beacon', complete('marches-watchtower')],
    ['Chart the Frostwood trail', complete('frostwood-trail')],
    ['Find the Ranger Shelter', save.quests?.['frostwood-shelter']?.status === 'discovered'],
    ['Rescue the Whitepine patrol', hasRescuedWhitepinePatrol(save)],
    ['Recover the Rimeglass Lens', hasCacheLens(save)],
    ['Light the Frostwood signal beacon', hasLitFrostSignal(save)],
    ['Secure the Northern Trail', complete('northern-trail')],
    ['Secure the Ashlands crossing', complete('ashlands-crossing')],
    ['Find the Kiln Outpost', save.quests?.['kiln-outpost']?.status === 'discovered'],
    ['Secure the foundry', complete('kiln-foundry')],
    ['Reach the Frostspire trailhead', complete('frostspire-trailhead')],
    ['Reach Upper Frostspire Camp', save.quests?.['summit-camp']?.status === 'discovered'],
    ['Defeat the Summit Eidolon', complete('frostspire-summit')],
    ['Reach the Sunken Empire quay', save.quests?.['sunken-quay']?.status === 'discovered'],
    ['Open the tidegate', hasOpenedTidegate(save)],
    ['Recover the Floodmark Compass', complete('sunken-gatekeeper')],
    ['Recover the Tidebound Codex', archiveCompleted(save)],
    ['Drain the archive service tunnel', sluiceDrained(save)],
    ['Recover the archive supply crate', archiveSupplyClaimed(save)],
  ];
  const next = objectives.findIndex(([, done]) => !done);
  journalList.replaceChildren();
  for (const [index, [title, done]] of objectives.entries()) {
    if (!done && index !== next) continue;
    const row = document.createElement('li');
    row.textContent = title + (done ? ' (complete)' : ' (next)');
    if (!done) row.setAttribute('aria-current', 'step');
    journalList.append(row);
  }
  journal.hidden = false;
}

function loadCampaign() {
  const restoreArchiveFocus = document.activeElement === archiveGrid;
  form.hidden = true;
  encounter.hidden = true;
  partyPanel.hidden = true;
  vendor.hidden = true;
  citadel.hidden = true;
  shelter.hidden = true;
  kiln.hidden = true;
  summitCamp.hidden = true;
  sunkenQuay.hidden = true;
  archive.hidden = true;
  waypointPanel.hidden = true;
  journal.hidden = true;
  try {
    rawSave = localStorage.getItem(key);
    exportBackup.disabled = rawSave === null;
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

    const problem = campaignRosterProblem(save);
    if (problem) {
      status.textContent = problem;
      return;
    }
    const [leader] = save.party;
    const startingClass = classes.get(leader.classId);

    renderParty(save);
    renderJournal(save);
    const destinations = availableWaypoints(save);
    waypointList.replaceChildren(...destinations.map(([id, destination]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Travel to ' + destination.name;
      button.addEventListener('click', () => updateCampaign(previous => travelToWaypoint(previous, id)));
      return button;
    }));
    waypointPanel.hidden = destinations.length === 0;
    const chapters = {awakening: 'Awakening', frostwood: 'Frostwood', ashlands: 'Ashlands', frostspire: 'Frostspire', sunken: 'Sunken Empire'};
    const chapter = chapters[save.chapterId] ?? 'Awakening';
    status.textContent = startingClass.name + ' · Level ' + leader.level + ' · ' + chapter;
    const checkpoint = save.checkpointId;
    const available = [];
    const rewardCollected = hasSentinelReward(save);
    const mapped = hasStormvaultMap(save);
    const inventory = [];
    if (rewardCollected) inventory.push(sentinelReward.name);
    if (mapped) inventory.push('Stormvault Map');
    if (hasCitadelReward(save)) inventory.push(citadelReward.name);
    if (hasCinderReward(save)) inventory.push(cinderReward.name);
    const forged = hasEmberEdge(save);
    if (forged) inventory.push(emberEdge.name);
    if (hasAshReward(save)) inventory.push(ashReward.name);
    if (hasFrostReward(save)) inventory.push(frostReward.name);
    if (hasCacheLens(save)) inventory.push(cacheLens.name);
    if (hasNorthpassKey(save)) inventory.push(northReward.name);
    if (hasAshlandsChart(save)) inventory.push(ashlandsReward.name);
    if (hasKilnLining(save)) inventory.push(kilnLining.name);
    if (hasFoundryWrit(save)) inventory.push(foundryReward.name);
    if (hasRidgeCrest(save)) inventory.push(spireReward.name);
    if (hasSummitStar(save)) inventory.push(summitReward.name);
    if (hasFloodmarkCompass(save)) inventory.push(drownedReward.name);
    if (archiveCompleted(save)) inventory.push(archiveCodex.name);
    const hasMantle = hasFrostMantle(save);
    if (hasMantle) inventory.push(frostMantle.name);
    const enemy = campaignEnemies.get(checkpoint?.split('-')[0]);
    archive.hidden = checkpoint !== 'drowned-archive';
    if (canUseArchiveCulvert(save)) {
      available.push('use-archive-culvert');
      culvertButton.textContent = checkpoint === 'sunken-quay'
        ? 'Take the culvert to the archive cache' : 'Take the culvert to the quay';
    }
    reward.hidden = inventory.length === 0;
    reward.textContent = 'Inventory: ' + inventory.join(', ');
    if (checkpoint === 'awakening-start') {
      report.textContent = 'A stormbound sentinel blocks the path out of the ruins.';
      available.push('enter');
    } else if (enemy && checkpoint.endsWith('-encounter')) {
      if (!Number.isSafeInteger(save.encounter?.enemyHp) || save.encounter.enemyHp < 1 ||
          save.encounter.enemyHp > enemy.health || leader.hp === 0) {
        report.textContent = 'The encounter could not be loaded.';
      } else {
        const exchange = save.encounter.damage !== undefined
          ? 'Dealt ' + save.encounter.damage + ' damage. Took ' + save.encounter.retaliation + '. '
          : '';
        const warning = isEnemyCharging(save.encounter, enemy)
          ? 'The ' + enemy.name.split(' ').at(-1) + ' is charging a heavy strike. ' +
            (enemy.drainsAbility ? 'Guard to protect your ability charges. ' : 'Guard to reduce damage. ')
          : '';
        const drained = save.encounter.drained ? 'The hex drained an ability charge. ' : '';
        const enraged = isEnemyEnraged(save.encounter, enemy);
        const armor = enemy.armor && !enraged
          ? (save.encounter.exposed ? 'The ' + enemy.name.split(' ').at(-1) + ' is exposed for your next attack. '
            : 'Armor absorbs ' + enemy.armor + ' damage. Guard the charged strike to create an opening. ')
          : '';
        const frost = enemy.frost ? 'Deepening cold: beast attack +' + frostAttackBonus(save.encounter, enemy, save) + '. ' : '';
        const adapted = enemy.adaptation && save.encounter.lastAttack
          ? 'Repeating your last ' + save.encounter.lastAttack + ' deals ' + enemy.adaptation + ' less damage. ' : '';
        const heat = enemy.heat ? 'Heat: ' + encounterHeat(save.encounter) + ' of 4. Guard cools it by up to ' + guardCooling(save) + '. ' : '';
        const phase = enraged ? 'The Colossus is enraged. Its armor has shattered, and its attack is up by 3. ' : '';
        const ward = enemyWard(save.encounter, enemy);
        const wardStatus = ward ? 'Ward blocks ' + enemy.ward + ' damage from ' + (ward === 'strike' ? 'strikes' : 'abilities') + ' this turn. ' : '';
        const tide = enemyHighTide(save.encounter, enemy) ? 'High tide strengthens the Gatekeeper and absorbs 4 damage. Guard until it falls. ' : '';
        report.textContent = exchange + drained + warning + armor + frost + heat + adapted + phase + wardStatus + tide + enemy.name + ' · HP ' + save.encounter.enemyHp + '/' +
          enemy.health + ' · Your HP ' + leader.hp + '/' + maxHealth(leader);
        const uses = save.encounter.abilityUses ?? startingAbilityUses;
        ability.textContent = startingClass.ability + ' (' + uses + ' left)';
        ability.disabled = uses === 0;
        available.push('strike', 'ability', 'guard');
      }
    } else if (checkpoint === 'awakening-defeated') {
      report.textContent = 'The sentinel drove you back. Return to the ruins at full health.';
      available.push('retry');
    } else if (checkpoint === 'stormvault-defeated') {
      report.textContent = 'The Warden drove you back. You can retry at full health.';
      available.push('retry');
    } else if (checkpoint === 'cinder-defeated') {
      report.textContent = 'The Revenant defeated your party. Return to the Citadel to recover.';
      available.push('retreat-cinder');
    } else if (checkpoint === 'ash-defeated') {
      report.textContent = 'The Keeper held the Ash Gate. Return to the Citadel to recover.';
      available.push('retreat-ash');
    } else if (checkpoint === 'frost-signal') {
      const [first, second, third] = frostSignalOrder(save.seed).map(id => signalMirrors.get(id));
      const {aligned, reset} = frostSignalProgress(save);
      report.textContent = (reset ? 'The reflection slipped. Start the sequence again. ' : '') +
        'The Lens shows ' + first + ' before ' + second + ', and ' + third + ' after ' + second +
        '. Mirrors aligned: ' + aligned + ' of 3.';
      available.push(...signalMirrors.keys(), 'leave-signal');
    } else if (checkpoint === 'frost-shelter') {
      const canRest = canRestAtFrostShelter(save);
      report.textContent = hasRescuedWhitepinePatrol(save)
        ? 'Whitepine patrol rescued. The rangers are back at the shelter.'
        : 'A ranger patrol is overdue from Whitepine Hollow.';
      if (canEnterWhitepineHollow(save)) available.push('enter-hollow');
      if (canApproachRimeCache(save)) {
        report.textContent += ' The rescued patrol found a guarded cache. Fight for combat XP, or bring an active Sable to bypass the guard.';
        available.push('fight-cache');
        if (canScoutRimeCache(save)) available.push('scout-cache');
      }
      const recovered = rimeCacheRoute(save);
      if (recovered) report.textContent = recovered === 'scouted'
        ? 'Sable found a hidden path. The Rimeglass Lens is back at the shelter.'
        : 'The Cache Warden fell. The Rimeglass Lens is back at the shelter.';
      if (canVisitFrostSignal(save)) available.push('visit-signal');
      if (hasLitFrostSignal(save)) report.textContent = 'Frostwood signal beacon lit. The northern trail is marked.';
      if (canTravelNorthernTrail(save)) available.push('travel-north');
      if (hasNorthpassKey(save)) report.textContent = 'Northern Trail secured. The Northpass Key is back at the shelter.';
      if (canEnterAshlands(save)) available.push('travel-ashlands');
      if (hasAshlandsChart(save)) report.textContent = 'Ashlands crossing secured. The Kiln Outpost Chart is back at the shelter.';
      if (canVisitKilnOutpost(save)) available.push('visit-kiln');
      shelter.hidden = false;
      shelterRest.disabled = !canRest;
      outfit.hidden = !canEquipFrostMantle(save);
      shelterStatus.textContent = (canRest ? 'Rest to restore party health.' : 'Your party is at full health.') +
        (hasMantle ? ' Frostwoven Mantle reduces the cold attack bonus by up to 2.' : '');
      available.push('leave-frost-shelter');
    } else if (checkpoint === 'kiln-outpost') {
      report.textContent = hasFoundryWrit(save)
        ? 'Foundry secured. The Frostspire Passage Writ is safe at the outpost.'
        : 'The chart led you to the Kiln Outpost. The old foundry still runs beyond the yard.';
      kiln.hidden = false;
      kilnRest.disabled = !canRestAtKiln(save);
      kilnSalvage.hidden = !canSalvageKiln(save);
      kilnForge.hidden = !canForgeKilnLining(save);
      kilnStatus.textContent = 'Supply crates: ' + (save.citadel?.supplies ?? 0) + '.' +
        (hasKilnLining(save) ? ' Heatguard Lining equipped. Guard cools up to 3 heat.' : '');
      available.push('leave-kiln');
      if (canEnterFoundry(save)) available.push('enter-foundry');
      if (canTravelFrostspire(save)) available.push('travel-spire');
      if (hasRidgeCrest(save)) report.textContent = 'Frostspire trailhead secured. The Ridge Crest is safe at the outpost.';
      if (canVisitSummitCamp(save)) available.push('visit-summit');
    } else if (checkpoint === 'summit-camp') {
      report.textContent = hasSummitStar(save)
        ? 'Frostspire summit secured. The Summit Star is safe at camp.'
        : 'The Ridge Crest opened the upper camp. The Eidolon guards the summit above it.';
      summitCamp.hidden = false;
      summitRest.disabled = !canRestAtSummit(save);
      available.push('leave-summit');
      if (canEnterSummit(save)) available.push('enter-summit');
      if (canTravelSunkenQuay(save)) available.push('travel-sunken');
    } else if (checkpoint === 'sunken-quay') {
      report.textContent = hasFloodmarkCompass(save)
        ? 'Drowned Gatekeeper defeated. The Floodmark Compass is safe at the quay.'
        : 'The Summit Star revealed the Sunken Empire quay below Frostspire.';
      sunkenQuay.hidden = false;
      quayRest.disabled = !canRestAtSunkenQuay(save);
      available.push('leave-sunken');
      if (!hasOpenedTidegate(save)) available.push('check-tidegate');
      if (canEnterDrownedGate(save)) available.push('enter-drowned');
      if (canVisitDrownedArchive(save)) available.push('visit-archive');
    } else if (checkpoint === 'drowned-archive') {
      const position = archivePosition(save);
      report.textContent = 'Drowned Archive. You are in the ' + archiveTileName(save, position) + '.' +
        (sluiceDrained(save) ? ' The service tunnel is dry.' :
          archiveCompleted(save) ? ' The Tidebound Codex is recovered. The pump chamber is accessible from the vault.' :
            ' Follow the dry rooms to the vault.');
      if (canEnterSluiceworks(save)) available.push('enter-sluice');
      if (canClaimArchiveSupply(save)) available.push('claim-archive-supply');
      archiveButtons.forEach((tile, index) => {
        const name = archiveTileName(save, index);
        tile.textContent = name ?? 'Flooded';
        tile.classList.toggle('archive-flooded', !name);
        tile.disabled = !canMoveInArchive(save, index);
        if (index === position) tile.setAttribute('aria-current', 'location');
        else tile.removeAttribute('aria-current');
      });
      if (restoreArchiveFocus) archiveGrid.focus({preventScroll: true});
      available.push('leave-archive');
    } else if (checkpoint === 'sunken-tidegate') {
      const tide = sunkenTide(save);
      report.textContent = 'The tide is ' + tide + '. The gate can only be opened at low tide.';
      available.push('wait-tide', 'leave-tidegate');
      if (tide === 'low') available.push('open-tidegate');
    } else if (checkpoint === 'sluice-defeated') {
      report.textContent = 'The Construct held the chamber. Retreat to the vault and rest at the quay before trying again.';
      available.push('retreat-sluice');
    } else if (checkpoint === 'drowned-defeated') {
      report.textContent = 'The Gatekeeper drove you back. Return to the Sunken Quay to recover.';
      available.push('retreat-drowned');
    } else if (checkpoint === 'summit-defeated') {
      report.textContent = 'The Eidolon drove you from the summit. Return to the upper camp to recover.';
      available.push('retreat-summit');
    } else if (checkpoint === 'spire-defeated') {
      report.textContent = 'The Colossus held the trailhead. Return to the Kiln Outpost to recover.';
      available.push('retreat-spire');
    } else if (checkpoint === 'foundry-defeated') {
      report.textContent = 'The Engine held the foundry. Return to the Kiln Outpost to recover.';
      available.push('retreat-foundry');
    } else if (checkpoint === 'ashlands-defeated') {
      report.textContent = 'The Ram held the crossing. Return to the Ranger Shelter to recover.';
      available.push('retreat-ashlands');
    } else if (checkpoint === 'north-defeated') {
      report.textContent = 'The Sentinel held the Northern Trail. Return to the Ranger Shelter to recover.';
      available.push('retreat-north');
    } else if (checkpoint === 'cache-defeated') {
      report.textContent = 'The Cache Warden drove you back. Return to the Ranger Shelter to recover.';
      available.push('retreat-cache');
    } else if (checkpoint === 'hollow-defeated') {
      report.textContent = 'The Stalker drove you back. Return to the Ranger Shelter to recover.';
      available.push('retreat-hollow');
    } else if (checkpoint === 'frost-defeated') {
      report.textContent = 'The Beast drove your party from Frostwood. Return to the Citadel to recover.';
      available.push('retreat-frost');
    } else if (checkpoint === 'watch-defeated') {
      report.textContent = 'The Hexer held the watchtower. Return to the Citadel to recover.';
      available.push('retreat-watch');
    } else if (checkpoint === 'marches-crossing') {
      const canTakeRavine = canTakeMarchesRoute(save, 'ravine');
      report.textContent = 'Ember Marches. The Stone Causeway is safe and has one crate. ' +
        'The Cinder Ravine has two crates but costs each party member 4 HP.' +
        (canTakeRavine ? '' : ' Everyone needs more than 4 HP to take the ravine.');
      available.push('causeway', 'return-marches');
      if (canTakeRavine) available.push('ravine');
    } else if (checkpoint === 'marches-cache') {
      const route = marchesRoutes.get(save.quests?.['ember-marches']?.route);
      if (route) {
        report.textContent = route.name + '. You found ' + route.supplies +
          (route.supplies === 1 ? ' supply crate.' : ' supply crates.');
        available.push('recover-marches');
      } else {
        report.textContent = 'The Ember Marches route could not be loaded.';
      }
    } else if (['stormvault-cleared', 'cinder-cleared', 'ash-cleared', 'marches-cleared', 'watch-cleared', 'frost-cleared'].includes(checkpoint)) {
      const built = hasCitadelInfirmary(save);
      const canBuild = canBuildCitadelInfirmary(save);
      const canRest = canRestAtCitadel(save);
      const result = {'stormvault-cleared': 'Stormvault cleared.', 'cinder-cleared': 'Cinder Pass cleared.',
        'ash-cleared': 'Ash Gate secured. The Citadel has its first route beyond the pass.',
        'marches-cleared': (hasMarchesBridge(save) ? 'Marches bridge repaired. ' : 'Ember Marches scouted. ') +
          'Citadel supply crates: ' + (save.citadel?.supplies ?? 0) + '.',
        'watch-cleared': 'Watchtower secured. The far-bank beacon lights the road to Frostwood.',
        'frost-cleared': 'Frostwood trail secured. Bring the chart back to the Citadel.'};
      report.textContent = result[checkpoint];
      if (canEnterAshGate(save)) available.push('enter-ash');
      if (canScoutMarches(save)) available.push('scout-marches');
      if (canEnterWatchtower(save)) available.push('enter-watch');
      if (canTravelToFrostwood(save)) available.push('travel-frost');
      if (canVisitFrostShelter(save)) available.push('visit-frost-shelter');
      if (canEnterCinderPass(save)) available.push('enter-cinder');
      citadel.hidden = !built && !canBuild;
      build.hidden = !canBuild;
      rest.hidden = !built;
      rest.disabled = !canRest;
      forge.hidden = !canForgeEmberEdge(save);
      bridge.hidden = !canRepairMarchesBridge(save);
      equipment.hidden = !forged || leader.equipment?.weapon !== emberEdge.id;
      equipment.textContent = emberEdge.name + ' equipped. Strike power: ' + leaderAttackPower(save) + '.';
      citadelStatus.textContent = built
        ? (canRest ? 'Infirmary built. Your party can rest here.' : 'Infirmary built. Your party is at full health.')
        : 'Use the Citadel Keystone to build an infirmary for your party.';
    } else if (checkpoint === 'awakening-cleared') {
      report.textContent = 'Sentinel defeated. ' + leader.xp + ' total XP.';
      if (canClaimSentinelReward(save)) available.push('claim-reward');
      if (canEnterStormvault(save)) available.push('enter-stormvault');
      const canTrade = canTradeForStormvaultMap(save);
      trade.hidden = !canTrade;
      vendor.hidden = !canTrade && !mapped;
      vendorStatus.textContent = mapped
        ? 'Quest unlocked: Find the Stormvault.'
        : 'The trader will exchange a Stormvault Map for your Stormglass Shard.';
    } else {
      report.textContent = 'This campaign checkpoint requires a compatible version.';
    }

    for (const button of actions) button.hidden = !available.includes(button.value);
    encounter.hidden = false;
  } catch {
    status.textContent = 'The campaign save could not be read.';
  }
}

function withCampaignLock(expected, write, onError) {
  const update = () => {
    try {
      if (localStorage.getItem(key) !== expected) {
        loadCampaign();
        onError('The campaign changed in another tab. Try again.');
        return;
      }
      write();
      loadCampaign();
    } catch {
      onError('The campaign could not be saved. Try again.');
    }
  };

  if (navigator.locks) {
    void navigator.locks.request(key, update).catch(() => onError('The campaign could not be saved. Try again.'));
  } else {
    update();
  }
}

function updateCampaign(change) {
  const expected = rawSave;
  withCampaignLock(expected, () => {
    const previous = JSON.parse(expected);
    const next = change(previous);
    if (next !== previous) window.SohStxStorage.write(localStorage, key, next);
  }, message => { status.textContent = message; });
}

exportBackup.addEventListener('click', () => {
  if (rawSave == null) return;
  const url = URL.createObjectURL(new Blob([rawSave], {type: 'application/json'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'tempest-delver-campaign.json';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

backupFile.addEventListener('change', async () => {
  const selection = ++fileSelection;
  pendingBackup = undefined;
  applyBackup.hidden = true;
  backupStatus.textContent = '';
  const [file] = backupFile.files;
  if (!file) return;
  if (file.size > maxCampaignBackupBytes) {
    backupStatus.textContent = 'Choose a campaign backup smaller than 128 KB.';
    return;
  }
  try {
    const saved = parseCampaignBackup(await file.text());
    if (selection !== fileSelection) return;
    const expected = rawSave;
    pendingBackup = {saved, expected};
    applyBackup.textContent = expected === null ? 'Restore campaign' : 'Replace campaign with this backup';
    backupStatus.textContent = 'Backup ready: level ' + saved.party[0].level + ' ' + classes.get(saved.party[0].classId).name + '.';
    applyBackup.hidden = false;
  } catch (error) {
    if (selection !== fileSelection) return;
    backupStatus.textContent = error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message;
  }
});

applyBackup.addEventListener('click', () => {
  if (!pendingBackup) return;
  const {saved, expected} = pendingBackup;
  pendingBackup = undefined;
  applyBackup.hidden = true;
  backupFile.value = '';
  withCampaignLock(expected, () => {
    window.SohStxStorage.write(localStorage, key, saved);
    backupStatus.textContent = 'Campaign restored.';
  }, message => { backupStatus.textContent = message; });
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const classId = classPicker.value;
  const startingClass = classes.get(classId);
  if (!startingClass || startingClass.recruitOnly) return;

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
