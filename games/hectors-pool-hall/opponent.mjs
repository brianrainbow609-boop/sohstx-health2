import {POCKETS,BALL_RADIUS,TABLE,placeCueBall} from './pool.mjs';

export const DIFFICULTIES=[
 {name:'Beginner',jitter:.34,power:.48},
 {name:'Casual',jitter:.25,power:.56},
 {name:'Club',jitter:.17,power:.64},
 {name:'Skilled',jitter:.105,power:.70},
 {name:'Expert',jitter:.055,power:.77},
 {name:'Legendary',jitter:.018,power:.84}
];

function placeAICue(balls,cue){
 if(placeCueBall(balls,cue))return true;
 const step=BALL_RADIUS*2;
 for(let y=TABLE.top+step;y<=TABLE.bottom-step;y+=step){
  for(let x=TABLE.left+step;x<=TABLE.right-step;x+=step){
   if(placeCueBall(balls,{x,y}))return true;
  }
 }
 return false;
}

export function chooseShot(balls,difficulty=1,rng=Math.random,eligibleNumbers=null,{ballInHand=false}={}){
 const cue=balls.find(b=>b.number===0&&b.active);
 if(!cue) return null;
 const level=DIFFICULTIES[Math.max(0,Math.min(5,difficulty|0))];
 const targets=balls.filter(b=>b.active&&b.number!==0&&(!Array.isArray(eligibleNumbers)||eligibleNumbers.includes(b.number)));
 if(!targets.length)return null;
 if(ballInHand&&!placeAICue(balls,cue))return null;
 let best=null;
 for(const ball of targets){
  for(const pocket of POCKETS){
   const pd=Math.hypot(pocket.x-ball.x,pocket.y-ball.y);
   const ux=(pocket.x-ball.x)/(pd||1),uy=(pocket.y-ball.y)/(pd||1);
   // Aim slightly inside the collision boundary so a physics step can register contact.
   const impactOffset=BALL_RADIUS*1.8;
   const ghost={x:ball.x-ux*impactOffset,y:ball.y-uy*impactOffset};
   if((ghost.x-cue.x)*ux+(ghost.y-cue.y)*uy<=0)continue;
   const score=Math.hypot(ghost.x-cue.x,ghost.y-cue.y)+pd*.42;
   if(!best||score<best.score)best={x:ghost.x,y:ghost.y,score,pocketIndex:POCKETS.indexOf(pocket)};
  }
 }
 if(!best){
  const ball=targets[0];
  best={x:ball.x,y:ball.y,pocketIndex:POCKETS.reduce((nearest,pocket,index)=>
   Math.hypot(pocket.x-ball.x,pocket.y-ball.y)<Math.hypot(POCKETS[nearest].x-ball.x,POCKETS[nearest].y-ball.y)
    ?index:nearest,0)};
 }
 const angle=Math.atan2(best.y-cue.y,best.x-cue.x)+(rng()-.5)*level.jitter;
 const distance=Math.hypot(best.x-cue.x,best.y-cue.y);
 return {
  x:cue.x+Math.cos(angle)*distance,
  y:cue.y+Math.sin(angle)*distance,
  power:Math.max(.2,Math.min(1,level.power+(rng()-.5)*level.jitter)),
  pocketIndex:best.pocketIndex
 };
}
