// Replace this aggregate snapshot to refresh the report.
const snapshot = {
  period: 'November 27–December 3, 2026',
  updated: 'December 4, 2026',
  returnLookback: 'November 1',
  audience: { distinct: 8, returning: 2 },
  traffic: [
    { day: 'Nov 27', requests: 14261, pageviews: 3377 },
    { day: 'Nov 28', requests: 28924, pageviews: 3019 },
    { day: 'Nov 29', requests: 10502, pageviews: 3248 },
    { day: 'Nov 30', requests: 9868, pageviews: 2823 },
    { day: 'Dec 1', requests: 20972, pageviews: 3893 },
    { day: 'Dec 2', requests: 20164, pageviews: 4562 },
    { day: 'Dec 3', requests: 10075, pageviews: 3281 },
  ],
  pages: [
    ['Homepage', 63], ['Game Hub', 63], ["NickG's Crane", 12],
    ["Hector's Pool Hall", 11], ['Tire Shots Rival', 8],
  ],
  gameEvents: [['Game opens', 22], ['Game starts', 8], ['Install instructions opened', 1]],
  gameStarts: [['Tire Shots Rival', 7], ["Hector's Pool Hall", 1]],
};
