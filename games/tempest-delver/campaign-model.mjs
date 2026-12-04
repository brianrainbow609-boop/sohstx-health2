export const classes = new Map([
  ['warrior', {name: 'Warrior', health: 26, power: 7, guard: 3, ability: 'Heavy Slash', bonus: 3, ward: 0}],
  ['guardian', {name: 'Guardian', health: 32, power: 4, guard: 6, ability: 'Shield Bash', bonus: 3, ward: 3}],
  ['mage', {name: 'Mage', health: 20, power: 8, guard: 2, ability: 'Storm Spark', bonus: 4, ward: 0}],
]);

export const firstEnemy = {name: 'Stormbound Sentinel', health: 21, power: 7};
const victoryXp = 20;
const healthPerLevel = 4;
export const startingAbilityUses = 2;

export function createLeader(classId) {
  return {id: 'leader', classId, level: 1, xp: 0, hp: classes.get(classId).health};
}

export function maxHealth(leader) {
  return classes.get(leader.classId).health + (leader.level - 1) * healthPerLevel;
}

export function awakeningAction(save, action) {
  const [leader, ...companions] = save.party;
  const startingClass = classes.get(leader.classId);
  const checkpoint = save.checkpointId;
  if ((checkpoint === 'awakening-start' && action === 'enter') ||
      (checkpoint === 'awakening-defeated' && action === 'retry')) {
    return {
      ...save,
      checkpointId: 'awakening-encounter',
      party: [{...leader, hp: maxHealth(leader)}, ...companions],
      encounter: {enemyHp: firstEnemy.health, abilityUses: startingAbilityUses},
    };
  }

  if (checkpoint !== 'awakening-encounter' || !['strike', 'ability'].includes(action)) return save;

  const usingAbility = action === 'ability';
  const remainingUses = save.encounter.abilityUses ?? startingAbilityUses;
  if (usingAbility && remainingUses === 0) return save;
  const abilityUses = remainingUses - Number(usingAbility);
  const damage = startingClass.power + leader.level - 1 + (usingAbility ? startingClass.bonus : 0);
  const enemyHp = Math.max(0, save.encounter.enemyHp - damage);
  if (enemyHp === 0) {
    const xp = leader.xp + victoryXp;
    const level = Math.max(leader.level, 1 + Math.floor(xp / victoryXp));
    const winner = {...leader, xp, level};
    winner.hp += (level - leader.level) * healthPerLevel;
    return {
      ...save,
      checkpointId: 'awakening-cleared',
      encounter: {enemyHp, damage, retaliation: 0, abilityUses},
      party: [winner, ...companions],
    };
  }

  const retaliation = Math.max(0, Math.max(1, firstEnemy.power - startingClass.guard) - (usingAbility ? startingClass.ward : 0));
  const hp = Math.max(0, leader.hp - retaliation);
  return {
    ...save,
    checkpointId: hp === 0 ? 'awakening-defeated' : checkpoint,
    encounter: {enemyHp, damage, retaliation, abilityUses},
    party: [{...leader, hp}, ...companions],
  };
}
