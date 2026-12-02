export const WIDTH = 1440;
export const HEIGHT = 960;
export const HOME = { x: 690, y: 568 };
export const stations = [[477, 498], [908, 460], [693, 383], [690, 568]];
export const paths = [
  [[477,498],[552,555],[690,568],[818,565],[908,460]],
  [[690,568],[684,472],[693,383],[700,281],[703,180]],
  [[477,498],[392,489],[296,501],[209,549]],
  [[908,460],[998,473],[1099,510],[1211,484]],
  [[690,568],[701,674],[768,757],[850,801]],
  [[690,568],[635,592],[594,620]],
  [[552,555],[556,415],[565,322],[631,293],[700,281]],
];
export const sites = [
  { id:'camp', x:690,y:521, kind:'fire', name:'Crew camp', region:'Shelter Bay' },
  { id:'lodge', x:693,y:365, kind:'lodge', name:'Longhouse', region:'Shelter Bay' },
  { id:'fruit', x:477,y:490, kind:'fruit', name:'Breadfruit grove', region:'West Grove' },
  { id:'spring', x:908,y:449, kind:'spring', name:'Freshwater spring', region:'Fern Basin' },
  { id:'wood', x:594,y:620, kind:'wood', name:'Driftwood stack', region:'Shelter Bay' },
  { id:'wreck', x:209,y:548, kind:'wreck', name:'The grounded cutter', region:'Castaway Strand' },
  { id:'ford', x:1067,y:510, kind:'bridge', name:'Broken footbridge', region:'Fern Basin' },
  { id:'cave', x:1211,y:472, kind:'cave', name:'Tideglass cave', region:'East Reef' },
  { id:'fish', x:850,y:799, kind:'fish', name:'Low-tide pools', region:'Southern Flats' },
  { id:'stone', x:565,y:322, kind:'stone', name:'Basalt outcrop', region:'Crown Ridge' },
  { id:'beacon', x:703,y:181, kind:'beacon', name:'Crown beacon', region:'Crown Ridge' },
];
export const regions = [
  {name:'Shelter Bay', x:689,y:550, rx:165,ry:125},
  {name:'West Grove', x:440,y:475, rx:170,ry:175},
  {name:'Fern Basin', x:940,y:477, rx:145,ry:170},
  {name:'Crown Ridge', x:690,y:255, rx:244,ry:130},
  {name:'Castaway Strand', x:238,y:545, rx:130,ry:115},
  {name:'East Reef', x:1220,y:496, rx:162,ry:155},
  {name:'Southern Flats', x:820,y:773, rx:285,ry:115},
];
export function regionAt(x,y) {
  const region = regions.find(r => ((x-r.x)/r.rx)**2 + ((y-r.y)/r.ry)**2 < 1);
  return region?.name || 'Island trails';
}
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function coastRadius(a) {
  return 1 + .06*Math.sin(5*a+.65) + .045*Math.cos(8*a) + .023*Math.sin(13*a);
}
export function coast(scale=1, offset=0) {
  return Array.from({length:180}, (_,i) => {
    const a = i*Math.PI/90;
    const radius = coastRadius(a)*scale;
    return [720+627*radius*Math.cos(a), 483+371*radius*Math.sin(a)+offset];
  });
}
export function onLand(x,y) {
  const dx=(x-720)/627, dy=(y-483)/371;
  return Math.hypot(dx,dy) < coastRadius(Math.atan2(dy,dx))*.98;
}
export function riverX(y) { return 1067 + 13*Math.sin((y-510)/54); }
export function walkable(x,y,bridge) {
  if (!onLand(x,y)) return false;
  if (x>1029 && x<1106 && Math.abs(x-riverX(y))<15)
    return bridge && Math.abs(y-510)<21;
  return true;
}
