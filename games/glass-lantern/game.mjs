import {puzzles,trace} from './optics.mjs';
const $=s=>document.querySelector(s), board=$('#board'), controls=$('#controls'), ns='http://www.w3.org/2000/svg';
let puzzle,selected=0;
const x=(n)=>24+n*56,y=(n)=>24+n*48;
function shape(tag,atts){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(atts))el.setAttribute(k,v);return el;}
function draw(){
 const {points,lit,loop}=trace(puzzle);
 $('#beam').setAttribute('d',points.map(([a,b],i)=>(i?'L':'M')+x(a)+' '+y(b)).join(' '));
 $('#source').setAttribute('cx',x(puzzle.source[0]));$('#source').setAttribute('cy',y(puzzle.source[1]));
 const target=$('#target');
 if(puzzle.target){target.setAttribute('visibility','visible');target.setAttribute('cx',x(puzzle.target[0]));target.setAttribute('cy',y(puzzle.target[1]));target.setAttribute('fill',lit?'#ffd36b':'#576782');}else target.setAttribute('visibility','hidden');
 $('#mirrors').replaceChildren(...puzzle.mirrors.map(([a,b,o],i)=>shape('path',{d:'M'+(x(a)-13)+' '+(y(b)+(o?13:-13))+' L'+(x(a)+13)+' '+(y(b)+(o?-13:13)),stroke:i===selected?'#fff':'#a8cde9','stroke-width':7,'stroke-linecap':'round'})));
 for(const [i,b] of Array.from(controls.children).entries())b.setAttribute('aria-pressed',i===selected?'true':'false');
 const marker=$('#loop-marker');
 marker.setAttribute('visibility',loop===null?'hidden':'visible');
 if(loop!==null){marker.setAttribute('cx',x(puzzle.mirrors[loop][0]));marker.setAttribute('cy',y(puzzle.mirrors[loop][1]));marker.setAttribute('data-mirror',loop);}else marker.removeAttribute('data-mirror');
 $('#status').textContent=loop!==null?'Beam loop detected. First mirror revisited is ringed.':lit?'Lantern lit! Puzzle solved.':puzzle.target?'Lantern dark.':'No beam loop.';
}
function rotate(i){selected=i;puzzle.mirrors[i][2]^=1;draw();}
function choose(key){puzzle=structuredClone(puzzles[key]);selected=0;controls.replaceChildren(...puzzle.mirrors.map((_,i)=>{const b=document.createElement('button');b.textContent='Rotate mirror '+(i+1);b.onclick=()=>rotate(i);return b}));board.dataset.puzzle=key;draw();}
board.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();if(!e.repeat)rotate(selected)}else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();selected=(selected+puzzle.mirrors.length+(e.code==='ArrowLeft'?-1:1))%puzzle.mirrors.length;draw();}});
$('#start').onclick=()=>choose('lantern');$('#loop').onclick=()=>choose('loop');$('#reset').onclick=()=>{choose(board.dataset.puzzle);board.focus();};
choose('lantern');