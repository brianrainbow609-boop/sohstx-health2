import {initial,act,isRunning} from './state.mjs';
let s=initial();
const $=id=>document.getElementById(id);
function render(){
 const running=isRunning(s);
 $('charge').textContent=s.charge+'/10';
 $('meter').value=s.charge;
 $('tutorial').textContent=s.step===1?'Step 1: Charge at least 4 units, then wire the conveyor.':'Step 2: Conveyor wired. Run a cycle to use one unit of charge.';
 $('belt').textContent=running?'Conveyor running':s.wired?'Conveyor stopped: battery empty. Wiring retained.':'Conveyor stopped';
 $('belt').classList.toggle('on',running);
 $('cycle').disabled=!running;
}
function move(a){
 const before=s;s=act(s,a);
 $('feedback').textContent=a==='crusher'?'Wrong machine for this challenge.':a==='conveyor'&&s===before&&!s.wired?'Not enough charge.':'';
 render();
}
for(const [id,a] of [['chargeBtn','charge'],['conveyor','conveyor'],['crusher','crusher'],['cycle','cycle'],['reset','reset']])$(id).onclick=()=>move(a);
render();
