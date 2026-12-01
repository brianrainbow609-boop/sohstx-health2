export const monetizationPolicy = Object.freeze({
  schemaVersion: 1,
  enabled: false,
  mode: 'disabled',
  channels: Object.freeze({advertising: false, donations: false, premiumGames: false,
    subscriptions: false, digitalDownloads: false, affiliates: false}),
  projects: Object.freeze({}),
  excluded: Object.freeze(['health', 'clinical', 'mission-control', 'private-tools']),
  providers: Object.freeze({payments: null, advertising: null}),
  liveChargesAllowed: false,
});
