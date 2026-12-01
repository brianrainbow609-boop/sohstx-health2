import {createGameMonetization} from '../shared/game-kit.mjs';

const mockAds = createGameMonetization('hockey', {policy: {
  schemaVersion: 1, enabled: true, mode: 'mock', channels: {advertising: true},
  excluded: [], projects: {hockey: {advertising: true}},
}});
const byId = id => document.getElementById(id);
const ad = byId('ad');
const price = 75;
let won = false;
let watched = false;
let unlocked = false;

function render(message = '') {
  const points = Number(won) * 50 + Number(watched) * 25 - Number(unlocked) * price;
  byId('points').textContent = points;
  byId('milestone').disabled = won;
  byId('rewarded').disabled = watched;
  byId('buy').disabled = unlocked || points < price;
  byId('buy').textContent = unlocked ? 'Arctic Blue jersey unlocked' : 'Unlock Arctic Blue jersey · 75 points';
  byId('jersey').classList.toggle('unlocked', unlocked);
  byId('jersey').setAttribute('aria-label', unlocked ? 'Arctic Blue jersey' : 'Default jersey');
  byId('status').textContent = message;
}

byId('milestone').onclick = () => {
  if (won) return;
  won = true;
  render('Match win earned 50 demo points.');
};
byId('banner').onclick = async () => {
  const result = await mockAds.requestAd('banner');
  byId('rink-banner').hidden = result.status !== 'mock';
};
byId('rewarded').onclick = async () => {
  const result = await mockAds.requestAd('rewarded');
  if (result.status === 'mock' && !watched && !ad.open) ad.showModal();
};
byId('skip').onclick = () => ad.close();
byId('finish').onclick = () => {
  if (!ad.open || watched) return;
  watched = true;
  ad.close();
  render('Demo ad completion earned 25 demo points.');
};
byId('buy').onclick = () => {
  if (byId('buy').disabled) return;
  unlocked = true;
  render('Arctic Blue jersey unlocked in the sandbox.');
};
byId('reset').onclick = () => {
  won = watched = unlocked = false;
  byId('rink-banner').hidden = true;
  render('Sandbox reset.');
};
render();
