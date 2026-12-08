import {settleShared} from './state.mjs';
const coins=document.querySelector('#coins');
const recap=document.querySelector('#recap');
const status=document.querySelector('#earned');
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const button=document.querySelector('#collect');
async function collect(onReturn) {
  if(button.disabled)return;
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  try {
    const {coins:balance,earned,awayMs}=await settleShared(localStorage,navigator.locks);
    coins.textContent=number.format(balance);
    if(onReturn&&awayMs>0){
      recap.textContent='Away '+number.format(awayMs/1000)+' s. Credited '+number.format(earned)+' resources.';
      recap.hidden=false;
    }else if(!onReturn){
      status.textContent='Credited '+number.format(earned)+' resources.';
    }
  }catch(error){status.textContent=error?.code==='OFFLINE_SAVE_LOCK_UNAVAILABLE'?'Safe saving unavailable in this browser; no credit applied.':'Save unavailable; no credit displayed.';}finally{button.disabled=false;button.removeAttribute('aria-busy');}
}
button.addEventListener('click',()=>collect(false));
collect(true);
