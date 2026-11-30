export const saveKey = 'sohstx.diamond-dugout.v1';
export const clubs = ['Omaha', 'Lincoln', 'Des Moines', 'Wichita', 'Sioux Falls', 'Topeka'];
const hitters = ['Rivera', 'Park', 'Cruz', 'Miller', 'Okafor', 'Nguyen', 'Reed', 'Silva', 'Bennett', 'Reyes', 'Hall', 'Brooks'];
const pitchers = ['Cole', 'Young', 'Kim', 'Foster'];
export const positions = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
export const tactics = ['Balanced', 'Power', 'Small ball'];
export const seasonLength = 20;

export function createSeason(random = Math.random, year = 1) {
  return {
    version: 1, year, day: 0, budget: 1200, tactic: 'Balanced', starter: 0, rotation: true, results: [],
    standings: clubs.map(() => ({ wins: 0, losses: 0, scored: 0, allowed: 0 })),
    hitters: hitters.map((name, id) => ({
      name, id, contact: 48 + Math.floor(random() * 34), power: 45 + Math.floor(random() * 36),
      fielding: 48 + Math.floor(random() * 35), fatigue: 0
    })),
    pitchers: pitchers.map((name, id) => ({
      name, id, command: 51 + Math.floor(random() * 32), fatigue: 0
    })),
    lineup: positions.map((_, index) => index)
  };
}

export function schedule(day) {
  const order = [0, 1, 2, 3, 4, 5];
  for (let round = 0; round < day % 5; round++) order.splice(1, 0, order.pop());
  return [0, 1, 2].map(index => {
    const pair = [order[index], order[5 - index]];
    return Math.floor(day / 5) % 2 ? pair.reverse() : pair;
  });
}

export function signPlayer(state, id) {
  const player = state.hitters[id];
  if (!player || state.lineup.includes(id) || player.contact > 89 || state.budget < 350 || state.day >= seasonLength) return false;
  state.budget -= 350;
  player.contact = Math.min(95, player.contact + 6);
  player.power = Math.min(95, player.power + 4);
  return true;
}

function halfInning(attack, defense, random, bonusRunner = false) {
  let outs = 0;
  let runs = 0;
  let bases = bonusRunner ? 2 : 0;
  while (outs < 3) {
    const hitter = attack.order[attack.next];
    attack.next = (attack.next + 1) % attack.order.length;
    const edge = (hitter.contact - hitter.fatigue / 3 - defense.command * .64 - defense.fielding * .36) / 350;
    const power = (hitter.power - 60) / 900 + (attack.tactic === 'Power' ? .022 : 0);
    const contact = attack.tactic === 'Small ball' ? .022 : attack.tactic === 'Power' ? -.018 : 0;
    const roll = random();
    let distance = 0;
    if (roll < .038 + power) distance = 4;
    else if (roll < .105 + power + edge / 2) distance = 2;
    else if (roll < .285 + edge + contact) distance = 1;
    else if (roll < .365 + edge + contact) {
      if (bases & 1) {
        if (bases & 2) {
          if (bases & 4) runs++;
          bases |= 4;
        }
        bases |= 2;
      }
      bases |= 1;
    } else {
      outs++;
      if (attack.tactic === 'Small ball' && outs < 3 && bases && random() < .28) {
        if (bases & 4) runs++;
        bases = (bases << 1) & 7;
      }
    }
    if (distance) {
      const moved = (bases << distance) | (1 << (distance - 1));
      for (let bit = 3; bit <= 6; bit++) if (moved & (1 << bit)) runs++;
      bases = moved & 7;
    }
  }
  return runs;
}

function playGame(away, home, random) {
  const innings = [];
  let visitor = 0;
  let host = 0;
  for (let inning = 1; inning <= 15; inning++) {
    const top = halfInning(away, home, random, inning > 9);
    visitor += top;
    const bottom = inning >= 9 && host > visitor ? null : halfInning(home, away, random, inning > 9);
    host += bottom ?? 0;
    innings.push([top, bottom]);
    if (inning >= 9 && visitor !== host) break;
  }
  if (visitor === host) {
    const decider = random() < .52 ? [0, 1] : [1, 0];
    innings.push(decider);
    visitor += decider[0];
    host += decider[1];
  }
  return { visitor, host, innings };
}

function team(state, id, random) {
  if (id) {
    return {
      order: Array.from({ length: 9 }, () => ({
        contact: 50 + random() * 28, power: 48 + random() * 30, fatigue: 0
      })),
      command: 54 + random() * 22, fielding: 53 + random() * 22, tactic: 'Balanced', next: 0
    };
  }
  const order = state.lineup.map(player => state.hitters[player]);
  const pitcher = state.pitchers[state.starter];
  return {
    order, command: pitcher.command - pitcher.fatigue * .5,
    fielding: order.slice(0, 8).reduce((sum, player) => sum + player.fielding - player.fatigue * .25, 0) / 8,
    tactic: state.tactic, next: 0
  };
}

export function advanceDay(state, random = Math.random) {
  if (state.day >= seasonLength) return null;
  let result;
  for (const [away, home] of schedule(state.day)) {
    const game = playGame(team(state, away, random), team(state, home, random), random);
    for (const [id, scored, allowed] of [[away, game.visitor, game.host], [home, game.host, game.visitor]]) {
      const record = state.standings[id];
      record[scored > allowed ? 'wins' : 'losses']++;
      record.scored += scored;
      record.allowed += allowed;
    }
    if (away === 0 || home === 0) {
      result = { ...game, away, home, starter: state.starter };
      state.budget += (away === 0 ? game.visitor > game.host : game.host > game.visitor) ? 100 : 65;
    }
  }
  state.hitters.forEach(player => {
    player.fatigue = state.lineup.includes(player.id) ? Math.min(46, player.fatigue + 6) : Math.max(0, player.fatigue - 16);
  });
  state.pitchers.forEach(player => {
    player.fatigue = player.id === state.starter ? Math.min(65, player.fatigue + 32) : Math.max(0, player.fatigue - 17);
  });
  if (state.rotation) state.starter = (state.starter + 1) % state.pitchers.length;
  state.results.push(result);
  state.day++;
  return result;
}

export function rankedStandings(state) {
  return state.standings.map((record, id) => ({ ...record, id }))
    .sort((a, b) => b.wins - a.wins || (b.scored - b.allowed) - (a.scored - a.allowed) || a.id - b.id);
}

export function restoreSeason(raw) {
  const state = JSON.parse(raw);
  const stat = value => Number.isInteger(value) && value >= 0 && value <= 100;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const clubId = value => Number.isInteger(value) && value >= 0 && value < clubs.length;
  if (state?.version !== 1 || !count(state.year) || !count(state.day) || state.day > seasonLength
      || !count(state.budget) || !tactics.includes(state.tactic) || typeof state.rotation !== 'boolean'
      || !Array.isArray(state.lineup) || state.lineup.length !== 9 || new Set(state.lineup).size !== 9
      || !state.lineup.every(id => Number.isInteger(id) && id >= 0 && id < hitters.length)
      || !Array.isArray(state.hitters) || state.hitters.length !== hitters.length
      || !state.hitters.every((p, i) => p?.id === i && p.name === hitters[i] && [p.contact, p.power, p.fielding, p.fatigue].every(stat))
      || !Array.isArray(state.pitchers) || state.pitchers.length !== pitchers.length
      || !state.pitchers.every((p, i) => p?.id === i && p.name === pitchers[i] && [p.command, p.fatigue].every(stat))
      || !Number.isInteger(state.starter) || state.starter < 0 || state.starter >= pitchers.length
      || !Array.isArray(state.standings) || state.standings.length !== clubs.length
      || !state.standings.every(r => r && [r.wins, r.losses, r.scored, r.allowed].every(count) && r.wins + r.losses === state.day)
      || !Array.isArray(state.results) || state.results.length !== state.day
      || !state.results.every(g => g && clubId(g.away) && clubId(g.home) && g.away !== g.home
        && (g.away === 0 || g.home === 0) && count(g.visitor) && count(g.host) && g.visitor !== g.host
        && Array.isArray(g.innings) && g.innings.length >= 9 && g.innings.length <= 16
        && g.innings.every(i => Array.isArray(i) && i.length === 2 && count(i[0]) && (i[1] === null || count(i[1]))))) {
    throw new Error('Invalid Diamond Dugout save');
  }
  return state;
}
