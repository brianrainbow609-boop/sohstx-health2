const channels = new Set(['advertising', 'donations', 'premiumGames', 'subscriptions',
  'digitalDownloads', 'affiliates']);
const hardExclusions = ['health', 'clinical', 'mission-control', 'private-tools'];

export function mayMonetize(config, channel, project, {liveCharge = false, mock = false} = {}) {
  if (config?.schemaVersion !== 1 || config.enabled !== true || config.mode !== (mock ? 'mock' : 'live')) return false;
  if (!channels.has(channel) || config.channels?.[channel] !== true) return false;
  if (typeof project !== 'string' || !Array.isArray(config.excluded)) return false;

  const projectId = project.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId)) return false;
  if ([...hardExclusions, ...config.excluded].some(exclusion =>
    typeof exclusion !== 'string' || !exclusion.trim() || projectId.includes(exclusion.trim().toLowerCase()))) return false;
  if (!config.projects || !Object.hasOwn(config.projects, projectId) ||
    config.projects[projectId]?.[channel] !== true) return false;

  return !liveCharge || (!mock && config.liveChargesAllowed === true && Boolean(config.providers?.payments));
}
