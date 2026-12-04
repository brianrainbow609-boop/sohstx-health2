import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCampaignBackup } from './campaign-backup.mjs';
import { archiveCompleted, archivePosition, availableWaypoints, moveInArchive, travelToWaypoint } from './campaign-archive.mjs';
import { activateReserve, awakeningAction, buildCitadelInfirmary, campaignEnemies, equipFrostMantle, frostAttackBonus, frostSignalOrder, createLeader, forgeEmberEdge, isEnemyCharging, moveCompanionToReserve, recruitCompanion, repairMarchesBridge, restAtCitadel, restAtFrostShelter, setPartyOrder, tradeForStormvaultMap } from './campaign-model.mjs';

function campaign(classId = 'guardian') {
  return { checkpointId: 'awakening-start', party: [createLeader(classId)] };
}

test('Codex travel only connects discovered camps and keeps the rest of the save intact', () => {
  const start = {...campaign(), checkpointId: 'sunken-quay', chapterId: 'sunken', inventory: [],
    quests: {'drowned-archive': {status: 'completed', position: 15},
      'frostwood-shelter': {status: 'discovered'}, 'sunken-quay': {status: 'discovered'}}};
  assert.deepEqual(availableWaypoints(start), []);
  const unlocked = {...start, inventory: [{id: 'drowned-archive-codex', itemId: 'tidebound-codex'}]};
  assert.deepEqual(availableWaypoints(unlocked).map(([id]) => id), ['frost-shelter']);
  assert.equal(travelToWaypoint(unlocked, 'kiln-outpost'), unlocked);
  for (const checkpointId of ['drowned-archive', 'drowned-encounter', 'drowned-defeated']) {
    assert.equal(availableWaypoints({...unlocked, checkpointId}).length, 0);
  }
  const arrived = travelToWaypoint(unlocked, 'frost-shelter');
  assert.deepEqual(arrived, {...unlocked, checkpointId: 'frost-shelter'});
  assert.deepEqual(travelToWaypoint(arrived, 'sunken-quay'), unlocked);
});

test('the Drowned Archive saves a dry route and awards the Codex only once', () => {
  const quay = {...campaign(), checkpointId: 'sunken-quay', inventory: []};
  assert.equal(awakeningAction(quay, 'visit-archive'), quay);
  const opened = awakeningAction({...quay, inventory: [
    {id: 'sunken-floodmark-compass', itemId: 'floodmark-compass'},
  ]}, 'visit-archive');
  assert.equal(moveInArchive(opened, 2), opened);
  const gallery = moveInArchive(opened, 1);
  assert.equal(moveInArchive(gallery, 2), gallery);
  const resumed = awakeningAction(awakeningAction(gallery, 'leave-archive'), 'visit-archive');
  assert.equal(archivePosition(resumed), 1);
  const recovered = [5, 6, 10, 14, 15].reduce(moveInArchive, resumed);
  assert.equal(archivePosition(recovered), 15);
  assert.equal(archiveCompleted(recovered), true);
  assert.equal(recovered.inventory.at(-1).itemId, 'tidebound-codex');
  assert.equal(moveInArchive(moveInArchive(recovered, 14), 15).inventory, recovered.inventory);
});

test('the Sunken tidegate opens only at low tide and the Gatekeeper rises with the water', () => {
  const start = {...campaign(), checkpointId: 'summit-camp', chapterId: 'frostspire',
    inventory: [{id: 'frostspire-summit-star', itemId: 'summit-star'}],
    party: [{id: 'leader', classId: 'guardian', level: 13, xp: 240, hp: 80}]};
  const quay = awakeningAction(start, 'travel-sunken');
  assert.equal(quay.chapterId, 'sunken');
  assert.equal(awakeningAction(quay, 'enter-drowned'), quay);
  const high = awakeningAction(quay, 'check-tidegate');
  assert.equal(awakeningAction(high, 'open-tidegate'), high);
  const falling = awakeningAction(high, 'wait-tide');
  const resumed = awakeningAction(awakeningAction(falling, 'leave-tidegate'), 'check-tidegate');
  assert.equal(resumed.quests['sunken-tidegate'].step, 1);
  const opened = awakeningAction(awakeningAction(resumed, 'wait-tide'), 'open-tidegate');
  assert.equal(opened.quests['sunken-tidegate'].status, 'completed');
  const entered = awakeningAction(opened, 'enter-drowned');
  const low = awakeningAction(entered, 'strike');
  const highStrike = awakeningAction(low, 'strike');
  assert.equal(highStrike.encounter.damage, low.encounter.damage - 4);
  assert.equal(highStrike.encounter.retaliation, low.encounter.retaliation + 4);
  const won = ['guard', 'ability', 'strike', 'guard', 'ability', 'strike', 'strike'].reduce(awakeningAction, low);
  assert.equal(won.checkpointId, 'sunken-quay');
  assert.equal(won.inventory.at(-1).itemId, 'floodmark-compass');
  assert.equal(awakeningAction(won, 'enter-drowned'), won);
});

test('Upper Frostspire Camp supports recovery and the Eidolon alternates wards', async () => {
  const {restAtSummit} = await import('./campaign-model.mjs');
  const start = {...campaign(), checkpointId: 'kiln-outpost', inventory: [
    {id: 'frostspire-ridge-crest', itemId: 'ridge-crest'},
  ], party: [{id: 'leader', classId: 'guardian', level: 12, xp: 220, hp: 1}]};
  const camp = awakeningAction(start, 'visit-summit');
  assert.equal(camp.quests['summit-camp'].status, 'discovered');
  const down = awakeningAction(awakeningAction(camp, 'enter-summit'), 'strike');
  assert.equal(awakeningAction(down, 'retreat-summit').checkpointId, 'summit-camp');
  const rested = restAtSummit(awakeningAction(down, 'retreat-summit'));
  assert.equal(rested.party[0].hp, 76);
  const entered = awakeningAction(rested, 'enter-summit');
  assert.equal(awakeningAction(entered, 'strike').encounter.damage, 10);
  const cast = awakeningAction(entered, 'ability');
  assert.equal(cast.encounter.damage, 18);
  assert.equal(awakeningAction(cast, 'ability').encounter.damage, 13);
  const won = ['strike', 'guard', 'strike', 'ability', 'strike', 'strike'].reduce(awakeningAction, cast);
  assert.equal(won.checkpointId, 'summit-camp');
  assert.equal(won.quests['frostspire-summit'].status, 'completed');
  assert.equal(won.inventory.at(-1).itemId, 'summit-star');
  assert.equal(awakeningAction(won, 'enter-summit'), won);
});

test('campaign backups round-trip an encounter and reject an incompatible or duplicated roster', () => {
  const start = {...campaign(), schemaVersion: 1, seed: 17, chapterId: 'awakening', inventory: [], quests: {}, citadel: {}};
  assert.deepEqual(parseCampaignBackup(JSON.stringify(start)), start);
  const battle = awakeningAction(start, 'enter');
  assert.deepEqual(parseCampaignBackup(JSON.stringify(battle)), battle);
  const joined = recruitCompanion(start, 'tamsin');
  assert.throws(() => parseCampaignBackup(JSON.stringify({...joined, reserves: [joined.party[1]]})), /party/);
  assert.throws(() => parseCampaignBackup(JSON.stringify({...start, schemaVersion: 2})), /version/);
  assert.throws(() => parseCampaignBackup(JSON.stringify({...battle, encounter: {enemyHp: 99}})), /invalid campaign progress/);
});

test('old campaign saves can start Awakening and victory advances XP once', () => {
  const original = campaign();
  let next = awakeningAction(original, 'enter');
  assert.equal(original.checkpointId, 'awakening-start');
  assert.equal(next.encounter.enemyHp, 21);
  next = awakeningAction(awakeningAction(next, 'ability'), 'ability');
  assert.equal(awakeningAction(next, 'ability'), next);
  next = awakeningAction(awakeningAction(next, 'strike'), 'strike');
  assert.equal(next.checkpointId, 'awakening-cleared');
  assert.equal(next.party[0].level, 2);
  assert.equal(next.party[0].xp, 20);
  assert.deepEqual(next.inventory, [{id: 'awakening-sentinel-reward', itemId: 'stormglass-shard'}]);
  assert.equal(awakeningAction(next, 'claim-reward'), next);
  const priorVictory = {...next, inventory: [{id: 'old-item', itemId: 'old-item'}]};
  const claimed = awakeningAction(priorVictory, 'claim-reward');
  assert.deepEqual(claimed.inventory, [...priorVictory.inventory, ...next.inventory]);
  assert.equal(claimed.party, priorVictory.party);
  assert.equal(next.party[0].hp, 31);
  assert.equal(awakeningAction(next, 'ability'), next);
  assert.equal(awakeningAction(next, 'enter'), next);
});

test('the trader exchanges one shard and unlocks Stormvault only once', () => {
  const start = campaign();
  assert.equal(tradeForStormvaultMap(start), start);
  const cleared = {...start, checkpointId: 'awakening-cleared', inventory: [{id: 'other', itemId: 'other'}]};
  assert.equal(tradeForStormvaultMap(cleared), cleared);
  const claimed = awakeningAction(cleared, 'claim-reward');
  const traded = tradeForStormvaultMap(claimed);
  assert.deepEqual(traded.inventory, [
    {id: 'other', itemId: 'other'},
    {id: 'awakening-stormvault-map', itemId: 'stormvault-map'},
  ]);
  assert.deepEqual(traded.quests, {'awakening-stormvault': {status: 'unlocked'}});
  assert.equal(tradeForStormvaultMap(traded), traded);
  assert.equal(awakeningAction(traded, 'claim-reward'), traded);
  assert.equal(traded.party, cleared.party);
});

test('Stormvault requires the map quest, supports retry and awards the keystone once', () => {
  const start = campaign();
  assert.equal(awakeningAction(start, 'enter-stormvault'), start);
  const cleared = {...start, checkpointId: 'awakening-cleared', inventory: []};
  const unlocked = tradeForStormvaultMap(awakeningAction(cleared, 'claim-reward'));
  const entered = awakeningAction(unlocked, 'enter-stormvault');
  assert.equal(entered.checkpointId, 'stormvault-encounter');
  assert.equal(entered.encounter.enemyHp, 30);
  const weakened = {...entered, party: [{...entered.party[0], hp: 1}]};
  const defeated = awakeningAction(weakened, 'strike');
  assert.equal(defeated.checkpointId, 'stormvault-defeated');
  assert.equal(defeated.party[0].xp, 0);
  assert.equal(defeated.inventory.length, 1);
  let resumed = awakeningAction(defeated, 'retry');
  assert.deepEqual(resumed, entered);
  for (const command of ['ability', 'ability', 'guard', 'strike', 'strike', 'strike', 'strike']) {
    resumed = awakeningAction(resumed, command);
  }
  assert.equal(resumed.checkpointId, 'stormvault-cleared');
  assert.equal(resumed.quests['awakening-stormvault'].status, 'completed');
  assert.deepEqual(resumed.inventory.at(-1), {id: 'stormvault-warden-reward', itemId: 'citadel-keystone'});
  assert.equal(resumed.party[0].xp, 20);
  assert.equal(awakeningAction(resumed, 'enter-stormvault'), resumed);
});

test('the Citadel infirmary spends one Keystone and restores party health on rest', () => {
  const start = campaign();
  assert.equal(buildCitadelInfirmary(start), start);
  assert.equal(restAtCitadel(start), start);
  const keystone = {id: 'stormvault-warden-reward', itemId: 'citadel-keystone'};
  const map = {id: 'awakening-stormvault-map', itemId: 'stormvault-map'};
  const cleared = {
    ...start,
    checkpointId: 'stormvault-cleared',
    inventory: [map, keystone],
    citadel: {existingUpgrade: 1},
    party: [{...createLeader('guardian'), hp: 16}, {...createLeader('mage'), id: 'oren', hp: 4}],
  };
  const built = buildCitadelInfirmary(cleared);
  assert.deepEqual(built.inventory, [map]);
  assert.deepEqual(built.citadel, {existingUpgrade: 1, infirmary: 1});
  assert.equal(buildCitadelInfirmary(built), built);
  const rested = restAtCitadel(built);
  assert.deepEqual(rested.party.map(member => member.hp), [32, 20]);
  assert.equal(rested.inventory, built.inventory);
  assert.equal(restAtCitadel(rested), rested);
  const fighting = {...built, checkpointId: 'stormvault-encounter'};
  assert.equal(restAtCitadel(fighting), fighting);
});

test('Cinder Pass uses current health, lets a defeated party retreat and rewards victory once', () => {
  const start = campaign();
  const upgraded = {...start, checkpointId: 'stormvault-cleared', inventory: [],
    citadel: {infirmary: 1}, party: [{id: 'leader', classId: 'guardian', level: 3, xp: 40, hp: 1}]};
  assert.equal(awakeningAction(start, 'enter-cinder'), start);
  const entered = awakeningAction(upgraded, 'enter-cinder');
  assert.equal(entered.checkpointId, 'cinder-encounter');
  assert.equal(entered.party[0].hp, 1);
  const defeated = awakeningAction(entered, 'strike');
  assert.equal(defeated.checkpointId, 'cinder-defeated');
  assert.equal(defeated.inventory.length, 0);
  const returned = awakeningAction(defeated, 'retreat-cinder');
  assert.equal(awakeningAction(returned, 'enter-cinder'), returned);
  let fight = awakeningAction(restAtCitadel(returned), 'enter-cinder');
  for (const action of ['ability', 'ability', 'guard', 'strike', 'strike']) {
    fight = awakeningAction(fight, action);
  }
  assert.equal(fight.checkpointId, 'cinder-cleared');
  assert.equal(fight.quests['cinder-pass'].status, 'completed');
  assert.deepEqual(fight.inventory, [{id: 'cinder-pass-reward', itemId: 'cinder-sigil'}]);
  assert.equal(fight.party[0].xp, 60);
  assert.equal(awakeningAction(fight, 'enter-cinder'), fight);
  assert.equal(restAtCitadel(fight).party[0].hp, 44);
});

test('forging spends the Cinder Sigil once and the equipped weapon adds strike damage', () => {
  const start = campaign();
  const sigil = {id: 'cinder-pass-reward', itemId: 'cinder-sigil'};
  const map = {id: 'awakening-stormvault-map', itemId: 'stormvault-map'};
  const cleared = {...start, checkpointId: 'cinder-cleared', inventory: [map, sigil],
    citadel: {infirmary: 1}};
  assert.equal(forgeEmberEdge({...cleared, checkpointId: 'cinder-encounter'}).inventory, cleared.inventory);
  const forged = forgeEmberEdge(cleared);
  assert.deepEqual(forged.inventory, [map, {id: 'citadel-ember-edge', itemId: 'ember-edge'}]);
  assert.equal(forged.party[0].equipment.weapon, 'citadel-ember-edge');
  assert.equal(forgeEmberEdge(forged), forged);

  const strike = save => awakeningAction({...save, checkpointId: 'cinder-encounter',
    encounter: {enemyHp: 30, abilityUses: 2, turn: 0}}, 'strike');
  assert.equal(strike(cleared).encounter.damage, 4);
  assert.equal(strike(forged).encounter.damage, 6);
  assert.equal(strike({...forged, inventory: [map]}).encounter.damage, 4);
});

test('Ash Gate armor rewards guarding a charge and pays out only once', () => {
  const start = {...campaign(), checkpointId: 'cinder-cleared', citadel: {infirmary: 1},
    inventory: [{id: 'cinder-pass-reward', itemId: 'cinder-sigil'}],
    party: [{id: 'leader', classId: 'guardian', level: 4, xp: 60, hp: 44}]};
  assert.equal(awakeningAction(start, 'enter-ash'), start);
  let fight = awakeningAction(forgeEmberEdge(start), 'enter-ash');
  assert.equal(fight.checkpointId, 'ash-encounter');
  const first = awakeningAction(fight, 'strike');
  assert.equal(first.encounter.damage, 6);
  const second = awakeningAction(first, 'strike');
  assert.equal(awakeningAction(second, 'strike').encounter.exposed, undefined);
  const guarded = awakeningAction(second, 'guard');
  assert.equal(guarded.encounter.exposed, true);
  fight = awakeningAction(guarded, 'ability');
  assert.equal(fight.encounter.damage, 12);
  assert.equal(fight.encounter.exposed, undefined);
  for (const action of ['ability', 'guard', 'strike']) fight = awakeningAction(fight, action);
  assert.equal(fight.checkpointId, 'ash-cleared');
  assert.equal(fight.quests['ash-gate'].status, 'completed');
  assert.deepEqual(fight.inventory.at(-1), {id: 'ash-gate-reward', itemId: 'ash-gate-seal'});
  assert.equal(awakeningAction(fight, 'enter-ash'), fight);
});

test('Ember Marches routes trade party health for supplies and can only pay out once', () => {
  const start = campaign();
  assert.equal(awakeningAction(start, 'scout-marches'), start);
  const gate = {...start, checkpointId: 'ash-cleared', inventory: [{id: 'ash-gate-reward', itemId: 'ash-gate-seal'}],
    citadel: {infirmary: 1, supplies: 4}, party: [{...start.party[0], hp: 4}]};
  let crossing = awakeningAction(gate, 'scout-marches');
  assert.equal(awakeningAction(crossing, 'ravine'), crossing);
  const safe = awakeningAction(awakeningAction(crossing, 'causeway'), 'recover-marches');
  assert.equal(safe.party[0].hp, 4);
  assert.equal(safe.citadel.supplies, 5);
  assert.equal(awakeningAction(safe, 'recover-marches'), safe);
  assert.equal(awakeningAction(safe, 'scout-marches'), safe);

  const rested = restAtCitadel(awakeningAction(crossing, 'return-marches'));
  crossing = awakeningAction(rested, 'scout-marches');
  const ravine = awakeningAction(crossing, 'ravine');
  assert.equal(ravine.party[0].hp, 28);
  assert.equal(awakeningAction(ravine, 'causeway'), ravine);
  const recovered = awakeningAction(ravine, 'recover-marches');
  assert.equal(recovered.citadel.supplies, 6);
  assert.equal(recovered.citadel.infirmary, 1);
  assert.deepEqual(recovered.quests['ember-marches'], {status: 'completed', route: 'ravine'});
});

test('one crate repairs the bridge, and Guard protects ability charges at the watchtower', () => {
  const start = {...campaign(), checkpointId: 'marches-cleared', citadel: {infirmary: 1, supplies: 1},
    party: [{id: 'leader', classId: 'guardian', level: 5, xp: 80, hp: 48}]};
  assert.equal(awakeningAction(start, 'enter-watch'), start);
  const repaired = repairMarchesBridge(start);
  assert.deepEqual(repaired.citadel, {infirmary: 1, supplies: 0, marchesBridge: 1});
  assert.equal(repairMarchesBridge(repaired), repaired);
  let fight = awakeningAction(repaired, 'enter-watch');
  fight = awakeningAction(awakeningAction(fight, 'strike'), 'strike');
  const exposed = awakeningAction(fight, 'strike');
  assert.equal(exposed.encounter.abilityUses, 1);
  assert.equal(exposed.encounter.drained, true);
  const guarded = awakeningAction(fight, 'guard');
  assert.equal(guarded.encounter.abilityUses, 2);
  const won = awakeningAction(awakeningAction(guarded, 'ability'), 'ability');
  assert.equal(won.checkpointId, 'watch-cleared');
  assert.equal(won.citadel.watchtowerSecured, true);
  assert.equal(won.quests['marches-watchtower'].status, 'completed');
  assert.equal(awakeningAction(won, 'enter-watch'), won);
});

test('the beacon opens Frostwood, where the cold increases enemy attack and victory saves the chart', () => {
  const start = {...campaign(), chapterId: 'awakening', checkpointId: 'watch-cleared',
    citadel: {infirmary: 1, watchtowerSecured: true}, inventory: [],
    party: [{id: 'leader', classId: 'guardian', level: 6, xp: 100, hp: 52}]};
  assert.equal(awakeningAction({...start, citadel: {}}, 'travel-frost').chapterId, 'awakening');
  let fight = awakeningAction(start, 'travel-frost');
  assert.equal(fight.chapterId, 'frostwood');
  assert.equal(fight.party, start.party);
  fight = awakeningAction(awakeningAction(fight, 'strike'), 'strike');
  fight = awakeningAction(fight, 'guard');
  assert.equal(fight.encounter.retaliation, 4);
  for (const action of ['ability', 'ability', 'strike']) fight = awakeningAction(fight, action);
  assert.equal(fight.checkpointId, 'frost-cleared');
  assert.equal(fight.quests['frostwood-trail'].status, 'completed');
  assert.deepEqual(fight.inventory, [{id: 'frostwood-trail-reward', itemId: 'frostwood-trail-chart'}]);
  assert.equal(awakeningAction(fight, 'travel-frost'), fight);
});

test('the Frostwood shelter saves discovery, recovery and cold gear without replacing a weapon', () => {
  const start = campaign();
  assert.equal(awakeningAction(start, 'visit-frost-shelter'), start);
  const cleared = {...start, checkpointId: 'frost-cleared',
    inventory: [{id: 'frostwood-trail-reward', itemId: 'frostwood-trail-chart'}],
    party: [{...start.party[0], hp: 16, equipment: {weapon: 'citadel-ember-edge'}}]};
  const shelter = awakeningAction(cleared, 'visit-frost-shelter');
  assert.equal(shelter.quests['frostwood-shelter'].status, 'discovered');
  const equipped = equipFrostMantle(shelter);
  assert.deepEqual(equipped.party[0].equipment,
    {weapon: 'citadel-ember-edge', mantle: 'frostwood-ranger-mantle'});
  assert.equal(equipFrostMantle(equipped), equipped);
  const frost = campaignEnemies.get('frost');
  assert.equal(frostAttackBonus({turn: 6}, frost, shelter), 3);
  assert.equal(frostAttackBonus({turn: 6}, frost, equipped), 1);
  assert.equal(frostAttackBonus({turn: 2}, frost, equipped), 0);
  const rested = restAtFrostShelter(equipped);
  assert.equal(rested.party[0].hp, 32);
  const returned = awakeningAction(rested, 'leave-frost-shelter');
  assert.equal(returned.checkpointId, 'frost-cleared');
  assert.equal(equipFrostMantle(awakeningAction(returned, 'visit-frost-shelter')).inventory, equipped.inventory);
});

test('Whitepine rescue returns to the shelter on victory or retreat, and the mantle reduces cold', () => {
  const start = {...campaign(), checkpointId: 'frost-shelter',
    inventory: [{id: 'frostwood-trail-reward', itemId: 'frostwood-trail-chart'}],
    party: [{id: 'leader', classId: 'guardian', level: 7, xp: 120, hp: 1}]};
  const battle = awakeningAction(start, 'enter-hollow');
  const down = awakeningAction(battle, 'strike');
  assert.equal(down.checkpointId, 'hollow-defeated');
  const returned = awakeningAction(down, 'retreat-hollow');
  assert.equal(returned.checkpointId, 'frost-shelter');
  assert.equal(awakeningAction(returned, 'enter-hollow'), returned);
  const rested = restAtFrostShelter(returned);
  const charged = save => ['strike', 'strike', 'guard'].reduce(awakeningAction, awakeningAction(save, 'enter-hollow'));
  assert.equal(charged(rested).encounter.retaliation, 5);
  const protectedFight = charged(equipFrostMantle(rested));
  assert.equal(protectedFight.encounter.retaliation, 4);
  const rescued = ['ability', 'ability', 'strike'].reduce(awakeningAction, protectedFight);
  assert.equal(rescued.checkpointId, 'frost-shelter');
  assert.equal(rescued.quests['whitepine-patrol'].status, 'completed');
  assert.equal(rescued.party[0].xp, 140);
  assert.equal(awakeningAction(rescued, 'enter-hollow'), rescued);
});

test('rescuing Sable unlocks shelter reserves without losing companion progress', () => {
  const start = recruitCompanion(recruitCompanion(recruitCompanion(campaign(), 'tamsin'), 'ilya'), 'oren');
  const shelter = {...start, checkpointId: 'frost-shelter', quests: {'whitepine-patrol': {status: 'completed'}}};
  assert.equal(recruitCompanion(shelter, 'sable'), shelter);
  assert.equal(moveCompanionToReserve(start, 'oren'), start);
  assert.equal(moveCompanionToReserve(shelter, 'leader'), shelter);
  const progress = {...shelter.party[3], level: 3, xp: 40, hp: 9, order: 'defend'};
  const waiting = moveCompanionToReserve({...shelter, party: [...shelter.party.slice(0, 3), progress]}, 'oren');
  assert.equal(waiting.reserves[0], progress);
  assert.equal(recruitCompanion(waiting, 'oren'), waiting);
  const recruited = recruitCompanion(waiting, 'sable');
  assert.equal(recruited.party.at(-1).classId, 'ranger');
  assert.equal(activateReserve(recruited, 'oren'), recruited);
  const restored = activateReserve(moveCompanionToReserve(recruited, 'sable'), 'oren');
  assert.equal(restored.party.at(-1), progress);
  assert.equal(restored.reserves[0].id, 'sable');
  const kiln = {...restored, checkpointId: 'kiln-outpost'};
  assert.equal(activateReserve(moveCompanionToReserve(kiln, 'oren'), 'sable').party.at(-1).id, 'sable');

  const strike = party => awakeningAction({...shelter, party, checkpointId: 'hollow-encounter',
    encounter: {enemyHp: 46, turn: 0, abilityUses: 2}}, 'strike').encounter.damage;
  assert.equal(strike([shelter.party[0], recruited.party.at(-1)]),
    strike([shelter.party[0], shelter.party[1]]) + 1);
});

test('Rime Cache accepts either an active Sable or a fight and only gives the lens once', () => {
  const start = {...campaign(), checkpointId: 'frost-shelter', inventory: [],
    quests: {'whitepine-patrol': {status: 'completed'}},
    party: [{id: 'leader', classId: 'guardian', level: 8, xp: 140, hp: 60}]};
  assert.equal(awakeningAction(start, 'scout-cache'), start);
  const recruited = recruitCompanion(start, 'sable');
  const reserve = moveCompanionToReserve(recruited, 'sable');
  assert.equal(awakeningAction(reserve, 'scout-cache'), reserve);
  const scouted = awakeningAction(recruited, 'scout-cache');
  assert.equal(scouted.quests['rime-cache'].route, 'scouted');
  assert.equal(scouted.party[0].xp, 140);
  assert.equal(awakeningAction(scouted, 'fight-cache'), scouted);
  let battle = awakeningAction(start, 'fight-cache');
  for (const action of ['strike', 'strike', 'guard', 'ability', 'ability']) {
    battle = awakeningAction(battle, action);
  }
  assert.equal(battle.checkpointId, 'frost-shelter');
  assert.equal(battle.quests['rime-cache'].route, 'fought');
  assert.equal(battle.party[0].xp, 160);
  assert.deepEqual(battle.inventory, scouted.inventory);
  assert.equal(awakeningAction(battle, 'fight-cache'), battle);
});

test('Frostwood mirror progress survives leaving and the beacon lights once', () => {
  const start = {...campaign(), seed: 3, checkpointId: 'frost-shelter', inventory: []};
  assert.equal(awakeningAction(start, 'visit-signal'), start);
  const withLens = {...start, inventory: [{id: 'rime-cache-lens', itemId: 'rimeglass-lens'}]};
  const [first, second, third] = frostSignalOrder(start.seed);
  assert.equal(new Set(Array.from({length: 6}, (_, seed) => frostSignalOrder(seed).join(','))).size, 6);
  let signal = awakeningAction(withLens, 'visit-signal');
  signal = awakeningAction(awakeningAction(signal, first), third);
  assert.deepEqual(signal.quests['frostwood-beacon'], {status: 'active', aligned: 0, reset: true});
  signal = awakeningAction(signal, first);
  signal = awakeningAction(awakeningAction(signal, 'leave-signal'), 'visit-signal');
  assert.equal(signal.quests['frostwood-beacon'].aligned, 1);
  const lit = awakeningAction(awakeningAction(signal, second), third);
  assert.equal(lit.checkpointId, 'frost-shelter');
  assert.deepEqual(lit.quests['frostwood-beacon'], {status: 'completed', aligned: 3});
  assert.equal(lit.inventory, withLens.inventory);
  assert.equal(awakeningAction(lit, 'visit-signal'), lit);
});

test('the Northern Trail guardian adapts to repeated attacks and the key drops once', () => {
  const start = {...campaign(), checkpointId: 'frost-shelter', inventory: [],
    quests: {'frostwood-beacon': {status: 'completed', aligned: 3}},
    party: [{id: 'leader', classId: 'guardian', level: 8, xp: 140, hp: 60}]};
  assert.equal(awakeningAction({...start, quests: {}}, 'travel-north').checkpointId, 'frost-shelter');
  const fight = awakeningAction(start, 'travel-north');
  const first = awakeningAction(fight, 'strike');
  assert.equal(first.encounter.damage, 11);
  assert.equal(awakeningAction(first, 'ability').encounter.damage, 14);
  const repeated = awakeningAction(first, 'strike');
  assert.equal(repeated.encounter.damage, 7);
  const guarded = awakeningAction(repeated, 'guard');
  assert.equal(awakeningAction(guarded, 'strike').encounter.damage, 11);
  const won = ['ability', 'strike', 'ability'].reduce(awakeningAction, guarded);
  assert.equal(won.checkpointId, 'frost-shelter');
  assert.equal(won.quests['northern-trail'].status, 'completed');
  assert.deepEqual(won.inventory, [{id: 'northpass-reward', itemId: 'northpass-key'}]);
  assert.equal(awakeningAction(won, 'travel-north'), won);
});

test('Northpass opens Ashlands and guarding reduces heat before the counterattack', () => {
  const start = {...campaign(), chapterId: 'frostwood', checkpointId: 'frost-shelter',
    inventory: [{id: 'northpass-reward', itemId: 'northpass-key'}],
    party: [{id: 'leader', classId: 'guardian', level: 9, xp: 160, hp: 64}]};
  assert.equal(awakeningAction({...start, inventory: []}, 'travel-ashlands').chapterId, 'frostwood');
  let fight = awakeningAction(start, 'travel-ashlands');
  assert.equal(fight.chapterId, 'ashlands');
  assert.equal(fight.party, start.party);
  fight = awakeningAction(awakeningAction(fight, 'strike'), 'strike');
  assert.equal(fight.encounter.heat, 2);
  assert.equal(awakeningAction(fight, 'strike').encounter.retaliation, 12);
  fight = awakeningAction(fight, 'guard');
  assert.equal(fight.encounter.heat, 0);
  assert.equal(fight.encounter.retaliation, 4);
  const won = ['ability', 'strike', 'ability'].reduce(awakeningAction, fight);
  assert.equal(won.checkpointId, 'frost-shelter');
  assert.equal(won.quests['ashlands-crossing'].status, 'completed');
  assert.deepEqual(won.inventory.at(-1), {id: 'ashlands-crossing-reward', itemId: 'kiln-outpost-chart'});
  assert.equal(awakeningAction(won, 'travel-ashlands'), won);
});

test('the Kiln Outpost provides one crate, equips heat lining and saves the foundry writ', async () => {
  const {forgeKilnLining, guardCooling, restAtKiln, salvageKiln} = await import('./campaign-model.mjs');
  const start = {...campaign(), checkpointId: 'frost-shelter', inventory: [
    {id: 'ashlands-crossing-reward', itemId: 'kiln-outpost-chart'},
  ], citadel: {supplies: 0}, party: [{id: 'leader', classId: 'guardian', level: 10, xp: 180, hp: 12}]};
  const outpost = awakeningAction(start, 'visit-kiln');
  assert.equal(outpost.quests['kiln-outpost'].status, 'discovered');
  assert.equal(forgeKilnLining(outpost), outpost);
  const salvaged = salvageKiln(outpost);
  assert.equal(salvaged.citadel.supplies, 1);
  assert.equal(salvageKiln(salvaged), salvaged);
  const forged = forgeKilnLining(salvaged);
  assert.equal(forged.citadel.supplies, 0);
  assert.equal(guardCooling(forged), 3);
  assert.equal(forgeKilnLining(forged), forged);
  const rested = restAtKiln(forged);
  assert.equal(rested.party[0].hp, 68);
  const fight = awakeningAction(rested, 'enter-foundry');
  const heated = {...fight, encounter: {...fight.encounter, turn: 3, heat: 3}};
  const unlined = awakeningAction({...heated, party: outpost.party}, 'guard');
  assert.equal(unlined.encounter.heat, 1);
  assert.equal(awakeningAction(heated, 'guard').encounter.heat, 0);
  const down = awakeningAction({...heated, party: [{...rested.party[0], hp: 1}]}, 'strike');
  assert.equal(down.checkpointId, 'foundry-defeated');
  assert.equal(awakeningAction(down, 'retreat-foundry').checkpointId, 'kiln-outpost');
  const won = ['strike', 'strike', 'guard', 'ability', 'strike', 'ability', 'strike']
    .reduce(awakeningAction, fight);
  assert.equal(won.checkpointId, 'kiln-outpost');
  assert.equal(won.quests['kiln-foundry'].status, 'completed');
  assert.equal(won.inventory.at(-1).itemId, 'frostspire-writ');
  assert.equal(awakeningAction(won, 'enter-foundry'), won);
});

test('the Writ opens Frostspire and the Colossus exchanges armor for damage at half health', () => {
  const start = {...campaign(), chapterId: 'ashlands', checkpointId: 'kiln-outpost',
    inventory: [{id: 'foundry-passage-writ', itemId: 'frostspire-writ'}],
    party: [{id: 'leader', classId: 'guardian', level: 11, xp: 200, hp: 72}]};
  assert.equal(awakeningAction({...start, inventory: []}, 'travel-spire').chapterId, 'ashlands');
  const entered = awakeningAction(start, 'travel-spire');
  assert.equal(entered.chapterId, 'frostspire');
  const armored = awakeningAction(entered, 'strike');
  assert.equal(armored.encounter.damage, 11);
  assert.equal(armored.encounter.retaliation, 7);
  const enraged = awakeningAction({...entered, encounter: {...entered.encounter, enemyHp: 36}}, 'strike');
  assert.equal(enraged.encounter.damage, 14);
  assert.equal(enraged.encounter.retaliation, 10);
  const defeated = awakeningAction({...entered, party: [{...entered.party[0], hp: 1}]}, 'strike');
  assert.equal(awakeningAction(defeated, 'retreat-spire').checkpointId, 'kiln-outpost');
  const won = ['strike', 'strike', 'guard', 'ability', 'strike', 'ability', 'strike']
    .reduce(awakeningAction, entered);
  assert.equal(won.checkpointId, 'kiln-outpost');
  assert.equal(won.quests['frostspire-trailhead'].status, 'completed');
  assert.equal(won.inventory.at(-1).itemId, 'ridge-crest');
  assert.equal(awakeningAction(won, 'travel-spire'), won);
});

test('defeat awards no XP and retry restores the starting encounter', () => {
  let next = awakeningAction(campaign('mage'), 'enter');
  next.party[0].hp = 1;
  next = awakeningAction(next, 'strike');
  assert.equal(next.checkpointId, 'awakening-defeated');
  assert.equal(next.party[0].xp, 0);
  assert.equal(awakeningAction(next, 'claim-reward'), next);
  assert.equal(next.inventory, undefined);
  assert.equal(awakeningAction(next, 'strike'), next);
  next = awakeningAction(next, 'retry');
  assert.equal(next.party[0].hp, 20);
  assert.equal(next.encounter.enemyHp, 21);
  assert.equal(next.checkpointId, 'awakening-encounter');
});

test('each class can clear the first encounter with its ability', () => {
  for (const classId of ['warrior', 'guardian', 'mage']) {
    let next = awakeningAction(campaign(classId), 'enter');
    next = awakeningAction(awakeningAction(next, 'ability'), 'ability');
    for (let turn = 0; turn < 3; turn++) next = awakeningAction(next, 'strike');
    assert.equal(next.checkpointId, 'awakening-cleared', classId);
  }
});

test('recruitment allows three distinct companions and closes during combat', () => {
  const original = campaign();
  const first = recruitCompanion(original, 'tamsin');
  assert.equal(original.party.length, 1);
  assert.equal(first.party.length, 2);
  assert.equal(recruitCompanion(first, 'tamsin'), first);
  const fighting = awakeningAction(first, 'enter');
  assert.equal(recruitCompanion(fighting, 'ilya'), fighting);
  const full = recruitCompanion(recruitCompanion(first, 'ilya'), 'oren');
  assert.equal(full.party.length, 4);
  assert.equal(recruitCompanion(full, 'unknown'), full);
});

test('changing a companion order changes the next exchange without spending a turn', () => {
  const recruited = recruitCompanion(campaign(), 'tamsin');
  const fighting = awakeningAction(recruited, 'enter');
  const focused = setPartyOrder(fighting, 'tamsin', 'focus');
  const defensive = setPartyOrder(fighting, 'tamsin', 'defend');
  assert.equal(focused.encounter, fighting.encounter);
  assert.equal(setPartyOrder(focused, 'leader', 'defend'), focused);
  assert.equal(setPartyOrder(focused, 'tamsin', 'unknown'), focused);
  const attack = awakeningAction(focused, 'strike');
  const protect = awakeningAction(defensive, 'strike');
  assert.equal(attack.encounter.enemyHp, 15);
  assert.equal(attack.party[0].hp, 31);
  assert.equal(protect.encounter.enemyHp, 17);
  assert.equal(protect.party[0].hp, 32);
});

test('guard reduces the telegraphed strike without spending an ability', () => {
  const start = awakeningAction(campaign(), 'enter');
  const charging = awakeningAction(awakeningAction(start, 'strike'), 'strike');
  assert.equal(isEnemyCharging(charging.encounter), true);
  assert.equal(awakeningAction(charging, 'strike').encounter.retaliation, 5);

  const guarded = awakeningAction(charging, 'guard');
  assert.equal(guarded.encounter.retaliation, 0);
  assert.equal(guarded.encounter.enemyHp, charging.encounter.enemyHp);
  assert.equal(guarded.encounter.abilityUses, charging.encounter.abilityUses);
  assert.equal(isEnemyCharging(guarded.encounter), false);

  const {turn, ...legacyEncounter} = charging.encounter;
  const resumed = awakeningAction({...charging, encounter: legacyEncounter}, 'strike');
  assert.equal(resumed.encounter.turn, 1);
  assert.equal(resumed.encounter.retaliation, 1);
});

test('the archive pump opens the flooded route and the crate can only be claimed once', () => {
  const vault = {
    ...campaign(), checkpointId: 'drowned-archive',
    quests: {'drowned-archive': {status: 'completed', position: 15}},
    citadel: {supplies: 2},
  };
  const landing = [14, 10].reduce(moveInArchive, vault);
  assert.equal(moveInArchive(landing, 11), landing);
  assert.equal(awakeningAction(landing, 'enter-sluice'), landing);
  const battle = awakeningAction(vault, 'enter-sluice');
  assert.equal(battle.checkpointId, 'sluice-encounter');
  const wounded = {...battle, party: [{...battle.party[0], hp: 1}]};
  const defeated = awakeningAction(wounded, 'strike');
  assert.equal(defeated.checkpointId, 'sluice-defeated');
  const retreated = awakeningAction(defeated, 'retreat-sluice');
  assert.equal(archivePosition(retreated), 15);
  assert.equal(awakeningAction(retreated, 'enter-sluice'), retreated);
  const cleared = awakeningAction({...battle, encounter: {...battle.encounter, enemyHp: 1}}, 'strike');
  assert.equal(awakeningAction(cleared, 'enter-sluice'), cleared);
  assert.equal(awakeningAction(cleared, 'claim-archive-supply'), cleared);
  const cache = [14, 10, 11, 7, 3].reduce(moveInArchive, cleared);
  assert.equal(archivePosition(JSON.parse(JSON.stringify(cache))), 3);
  const claimed = awakeningAction(cache, 'claim-archive-supply');
  assert.equal(claimed.citadel.supplies, 3);
  assert.equal(awakeningAction(claimed, 'claim-archive-supply'), claimed);
  const quay = awakeningAction(claimed, 'leave-archive');
  assert.equal(awakeningAction(quay, 'use-archive-culvert'), quay);
  assert.equal(awakeningAction(cleared, 'use-archive-culvert'), cleared);
  const opened = awakeningAction(claimed, 'use-archive-culvert');
  assert.equal(opened.checkpointId, 'sunken-quay');
  const reloaded = JSON.parse(JSON.stringify(opened));
  const returned = awakeningAction(reloaded, 'use-archive-culvert');
  assert.deepEqual(returned, {...opened, checkpointId: 'drowned-archive'});
  assert.equal(archivePosition(returned), 3);
});
