import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { jobs } from './model.mjs';

export const SAVE_KEY = 'nickg-crane';
const defaults = () => ({ scores: {}, damper: false, muted: false });

export function readProgress(storage) {
  try {
    const save = loadGame(storage, SAVE_KEY);
    if (!save || ![1, 2].includes(save.version)) return defaults();
    const data = save.data;
    const scores = {};
    for (let index = 0; index < jobs.length; index++) {
      const score = (save.version === 1 ? data.best : data.scores)?.[index];
      if (Number.isInteger(score) && score > 0 && score <= 100) scores[index] = score;
      else break;
    }
    return { scores, damper: Boolean(scores[1]) && data.damper === true, muted: data.muted === true };
  } catch {
    return defaults();
  }
}

export function persist(storage, progress) {
  try {
    return saveGame(storage, SAVE_KEY, createGameState({ name: "NickG's Crane and Rigging", version: 2, initial: progress }));
  } catch {
    return false;
  }
}

export const unlocked = progress => Math.min(jobs.length - 1, Object.keys(progress.scores).length);
