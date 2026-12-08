export const boards=[
 {word:'MOSS',rows:['#######','#@.Q.X#','#M###S#','#O.S..#','#######']},
 {word:'LEAF',rows:['#######','#@.Z.X#','#L###F#','#E.A..#','#######']},
 {word:'FROG',rows:['#######','#@F##X#','#..Q.G#','##R.O##','#######']}
];
export const headings={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
export function start(board){const y=board.rows.findIndex(r=>r.includes('@'));return {x:board.rows[y].indexOf('@'),y,used:[],letters:'',won:false};}
export function step(board,s,dir){
 if(s.won||!Object.hasOwn(headings,dir))return s;
 const [dx,dy]=headings[dir],x=s.x+dx,y=s.y+dy,cell=board.rows[y]?.[x];
 if(!cell||cell==='#'||(cell==='X'&&s.letters!==board.word))return s;
 const k=x+','+y,collect=cell!=='X'&&cell===board.word[s.letters.length]&&!s.used.includes(k);
 return {...s,x,y,used:collect?[...s.used,k]:s.used,letters:s.letters+(collect?cell:''),won:cell==='X'};
}
export function solve(board){
 const initial=start(board),todo=[{s:initial,path:[]}],seen=new Set();
 for(let i=0;i<todo.length;i++){
  const {s,path}=todo[i];if(s.won)return path;
  const k=[s.x,s.y,s.letters,...s.used].join('|');if(seen.has(k))continue;seen.add(k);
  for(const dir of Object.keys(headings)){const next=step(board,s,dir);if(next!==s)todo.push({s:next,path:[...path,dir]});}
 }
 return null;
}
