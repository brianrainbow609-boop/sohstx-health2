import {createGridMap} from './grid-map.mjs';export const map=createGridMap(['######','#S...#','#....#','#....#','######']);export const target=[4,1];export const initial=()=>({player:[1,1],crate:[2,1],moves:0});const eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];export const won=s=>eq(s.crate,target);export function move(s,dx,dy){if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1)return s;const add=p=>[p[0]+dx,p[1]+dy],open=p=>map.cells[p[1]]?.[p[0]]==='.';const p=add(s.player);if(!open(p))return s;let c=s.crate;if(eq(p,c)){c=add(c);if(!open(c))return s}return {player:p,crate:c,moves:s.moves+1}}
export const saveKey='sx-rewind-crates-v1';
export function session(storage){
 let s=initial(), history=[], moves=[], notice='';
 if(storage){
   try{
     const raw=storage.getItem(saveKey);
     if(raw!==null&&raw!==undefined){
       const saved=JSON.parse(raw);
       if(saved.version!==1||!Array.isArray(saved.moves)) throw Error('Unrecognized save');
       let restored=initial();const prior=[];
       for(const pair of saved.moves){
         if(!Array.isArray(pair)||pair.length!==2)throw Error('Invalid saved move');
         const next=move(restored,...pair);
         if(next===restored)throw Error('Blocked saved move');
         prior.push(restored);restored=next;
       }
       const asBoard=x=>JSON.stringify([x?.player,x?.crate,x?.moves]);
       if(asBoard(saved.current)!==asBoard(restored))throw Error('Saved board mismatch');
       s=restored;history=prior;moves=saved.moves;
     }
   }catch{notice='Could not restore the saved board. This session starts at the beginning.'}
 }
 function persist(){
   if(!storage)return;
   try{storage.setItem(saveKey,JSON.stringify({version:1,current:s,moves}));notice=''}
   catch{notice='Progress was not saved. You can still play and undo here.'}
 }
 return {
   read:()=>structuredClone(s),
   storageStatus:()=>notice,
   move(dx,dy){const next=move(s,dx,dy);if(next!==s){history.push(s);moves.push([dx,dy]);s=next;persist()}},
   undo(){if(history.length){s=history.pop();moves.pop();persist()}},
   reset(){s=initial();history=[];moves=[];persist()}
 };
}
