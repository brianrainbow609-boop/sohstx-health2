import {start,turn} from './state.mjs';
const $=id=>document.getElementById(id);
let state=start(),timer=null;
function render(note){
 $('cakes').textContent=state.cakes;
 $('coins').textContent=state.coins;
 $('serve').disabled=state.cakes<5;
 $('buy').disabled=state.burner||state.coins<1;
 $('buy').textContent=state.burner?'Second burner running':'Buy second burner · 1 coin';
 if(note)$('notice').textContent=note;
}
function sync(){
 clearInterval(timer);timer=null;
 if(state.burner&&!document.hidden)timer=setInterval(()=>{
  const next=turn(state,'auto',!document.hidden);
  if(next!==state){state=next;render('The second burner flipped another pancake.');}
 },2000);
}
for(const [id,action,note] of [['flip','flip','Pancake flipped.'],['serve','serve','Stack served. You earned a coin.'],['buy','buy','Second burner lit. It flips a pancake every two seconds.']]){
 $(id).addEventListener('click',()=>{
  const next=turn(state,action);
  if(next===state)return;
  state=next;render(note);
  if(action==='buy')sync();
 });
}
document.addEventListener('visibilitychange',sync);
window.addEventListener('pagehide',()=>{clearInterval(timer);timer=null;});
window.addEventListener('pageshow',sync);
render();