const delta=[[0,-1],[1,0],[0,1],[-1,0]];
const slash=[1,0,3,2], back=[3,2,1,0];
export const puzzles={
 lantern:{source:[0,2,1],target:[2,0],mirrors:[[2,2,0]]},
 loop:{source:[1,3,0],target:null,mirrors:[[1,1,1],[4,1,0],[4,4,1],[1,4,1]]}
};
export function trace({source,target,mirrors}){
 let [x,y,d]=source; const points=[[x,y]], seen=new Map();
 while(true){
  x+=delta[d][0]; y+=delta[d][1];points.push([x,y]);
  if(x<0||x>5||y<0||y>4)return {points,lit:false,loop:null};
  if(target&&x===target[0]&&y===target[1])return {points,lit:true,loop:null};
  const i=mirrors.findIndex(m=>m[0]===x&&m[1]===y);
  if(i<0)continue;
  const state=i+':'+d;
  if(seen.has(state))return {points,lit:false,loop:seen.get(state)};
  seen.set(state,i);d=(mirrors[i][2]?slash:back)[d];
 }
}