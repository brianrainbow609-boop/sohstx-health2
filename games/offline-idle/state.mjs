import {createGameState,saveGame,loadGame} from './kit.mjs';
const key='offline-idle-preview';
export function settle(storage,now=Date.now()){
  const valid=x=>Number.isSafeInteger(x)&&x>=0;
  if(!valid(now)) throw Error('Invalid clock');
  const s=loadGame(storage,key)??createGameState({name:'Offline Idle',initial:{coins:0,creditedThrough:now,lastSeenAt:now}});
  const {coins,creditedThrough,lastSeenAt=creditedThrough}=s.data;
  if(!valid(coins)||!valid(creditedThrough)||!valid(lastSeenAt)||lastSeenAt<creditedThrough) throw Error('Invalid saved state');
  const earned=Math.max(0,Math.floor((now-creditedThrough)/1000));
  const awayMs=Math.max(0,now-lastSeenAt);
  s.data={coins:coins+earned,creditedThrough:creditedThrough+earned*1000,lastSeenAt:Math.max(now,lastSeenAt)};
  if(!valid(s.data.coins)) throw Error('Balance overflow');
  saveGame(storage,key,s);
  return {...s.data,earned,awayMs};
}

export const saveLockName='sohstx-game-offline-idle-preview';
export async function settleShared(storage,locks,clock=()=>Date.now()){
  if(typeof locks?.request!=='function'){
    const e=new Error('Safe saving unavailable');
    e.code='OFFLINE_SAVE_LOCK_UNAVAILABLE';
    throw e;
  }
  return locks.request(saveLockName,{mode:'exclusive'},()=>settle(storage,clock()));
}
