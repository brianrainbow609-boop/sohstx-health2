import {monetizationPolicy} from './config.mjs';
import {mayMonetize} from './guard.mjs';

const placements = new Set(['banner', 'intermission', 'rewarded']);

export function createGameMonetization(project, {policy = monetizationPolicy} = {}) {
  const projectId = typeof project === 'string' ? project.trim().toLowerCase() : '';
  const capabilities = Object.freeze({
    advertising: mayMonetize(policy, 'advertising', projectId),
    premiumGames: mayMonetize(policy, 'premiumGames', projectId),
  });

  return Object.freeze({
    capabilities,
    async requestAd(placement) {
      if (!placements.has(placement)) throw new RangeError('Unknown ad placement');
      if (!mayMonetize(policy, 'advertising', projectId, {mock: true})) {
        return {status: 'unavailable', rewarded: false};
      }
      return {status: 'mock', placement, rewarded: false};
    },
  });
}
