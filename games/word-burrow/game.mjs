import {boards,start,step,headings} from './engine.mjs';
const q=i=>document.getElementById(i);let index=0,s,history=[];
const labels={'#':'Wall','.':'Passage','@':'Start','X':'Exit'};
function render(){const b=boards[index];q('target').textContent=b.word;q('progress').textContent=s.letters||'No letters yet';q('result').textContent=s.won?'Maze solved!':s.letters===b.word?'Word complete. Find the exit.':'Collect letters in order.';q('undo').disabled=!history.length; q('next').disabled=!s.won||index===boards.length-1; q('next').textContent=s.won&&index===boards.length-1?'All mazes complete':'Next Maze';
 q('maze').replaceChildren(...b.rows.flatMap((r,y)=>[...r].map((c,x)=>{const tile=document.createElement('span'),k=x+','+y,here=s.x===x&&s.y===y;
 tile.className='tile '+(c==='#'?'wall':here?'you':'');tile.textContent=here?'●':c==='X'?'⇥':(/[A-Z]/.test(c)&&!s.used.includes(k))?c:'';tile.setAttribute('aria-label',here?'You':labels[c]??c);return tile;})));}
function move(dir){const b=boards[index],d=headings[dir],cell=b.rows[s.y+d[1]]?.[s.x+d[0]],n=step(b,s,dir);let note='';if(cell==='X'&&s.letters!==b.word)note='Finish the word before using the exit.';else if(n!==s&&/^[A-Z]$/.test(cell||'')&&cell!=='X'&&n.letters===s.letters&&!s.used.includes(n.x+','+n.y))note='That is not the next letter.';if(n!==s){history.push(s);s=n;render();}q('feedback').textContent=note;}
function reset(){s=start(boards[index]);history=[];q('feedback').textContent='';render();}
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
document.addEventListener('keydown',e=>{const dir=e.key.slice(5).toLowerCase();if(e.key.startsWith('Arrow')&&Object.hasOwn(headings,dir)){e.preventDefault();move(dir);}});
q('level').addEventListener('change',e=>{index=Number(e.target.value);reset();});
q('undo').addEventListener('click',()=>{if(history.length){s=history.pop();render();}});
q('next').addEventListener('click',()=>{if(s.won&&index<boards.length-1){index++;q('level').value=String(index);reset();}});q('reset').addEventListener('click',reset);reset();
