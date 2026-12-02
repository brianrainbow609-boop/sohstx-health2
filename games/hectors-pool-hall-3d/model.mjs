import {createRack, placeCueBall, respotBall, shoot, stepPhysics, isMoving, TABLE, BALL_RADIUS} from '../hectors-pool-hall/pool.mjs';
import {chooseShot} from '../hectors-pool-hall/opponent.mjs';
import {resolveEightBallShot, resolveRotationShot} from '../hectors-pool-hall/rules.mjs';
import {resolveStraightPool, resolveCutthroat, cutthroatGroup} from '../hectors-pool-hall/arcade-rules.mjs';

export const MODES = {'8-ball':'Eight Ball','9-ball':'Nine Ball','10-ball':'Ten Ball','straight-pool':'Straight Pool',cutthroat:'Cutthroat',practice:'Practice'};
export const PLAYERS = ['player','computer','computer2'];
export const OPPONENTS = ['Hector','Erasmo','Bobert','Ray','Justin'];
export const SAVE = 'sohstx.hectors-pool-hall-3d.v1';
export const TICK = 1000 / 60;
const group = n => n >= 9 ? 'stripes' : n >= 1 && n <= 7 ? 'solids' : null;

export function newMatch(mode, opponent=0, difficulty=1) {
  return {mode, opponent, difficulty, balls:createRack(mode), turn:'player', groups:{player:null,computer:null},
    scores:{player:0,computer:0,computer2:0}, hand:false, message:'Rack ready. You break.', shot:null};
}

export function startShot(match, point, power, calledPocket) {
  if (match.turn === 'over' || match.shot || match.hand || !shoot(match.balls,point,power)) return false;
  match.shot = {shooter:match.turn, calledPocket, firstContact:null, pocketed:[],
    lowestBallAtStart:Math.min(...match.balls.filter(b=>b.active && b.number).map(b=>b.number))};
  match.message='Balls moving';
  return true;
}

export function place(match, point) {
  if (!match.hand || match.shot || !placeCueBall(match.balls,point)) return false;
  match.hand=false;
  match.message='Cue ball placed.';
  return true;
}

function restoreCue(balls) {
  const cue=balls[0];
  Object.assign(cue,{active:true,vx:0,vy:0});
  delete cue.pocketIndex;
  if (placeCueBall(balls,{x:250,y:280})) return;
  for (let y=TABLE.top+BALL_RADIUS; y<=TABLE.bottom-BALL_RADIUS; y+=BALL_RADIUS)
    for (let x=TABLE.left+BALL_RADIUS; x<=TABLE.right-BALL_RADIUS; x+=BALL_RADIUS)
      if (placeCueBall(balls,{x,y})) return;
}

export function resolve(match) {
  const {mode, balls, shot}=match;
  const input={...shot,mode,balls,groups:match.groups,scores:match.scores};
  let result;
  if (mode==='8-ball') result=resolveEightBallShot(input);
  else if (mode==='9-ball' || mode==='10-ball') result=resolveRotationShot(input);
  else if (mode==='straight-pool') result=resolveStraightPool(input);
  else if (mode==='cutthroat') result=resolveCutthroat(input);
  else result={turn:'player',score:shot.pocketed.filter(n=>n>0).length,reason:'Your shot'};
  match.shot=null;
  match.turn=result.turn;
  if (result.groups) match.groups=result.groups;
  if (result.scores) match.scores=result.scores;
  if (result.score) match.scores[shot.shooter]+=result.score;
  if (result.respotted != null) respotBall(balls,result.respotted);
  if (shot.pocketed.includes(0)) restoreCue(balls);
  for (const ball of balls) ball.vx=ball.vy=0;
  const rotationOrEight=['8-ball','9-ball','10-ball'].includes(mode);
  match.hand=Boolean(rotationOrEight && result.foul && !result.winner);
  match.message=result.winner ? (result.winner==='player'?'You win!':result.winner==='computer2'?'Opponent 2 wins!':OPPONENTS[match.opponent]+' wins!')
    : result.turn==='over'?'Rack complete.'
    : (result.foul?'Foul. ':'')+(result.reason || (shot.pocketed.includes(0)?'Cue ball reset':'Ready for the next shot'))+'.';
  if (result.turn!=='over' && ['practice','straight-pool'].includes(mode) && !balls.some(b=>b.active && b.number)) {
    match.balls=createRack(mode);
    match.message='Table cleared. Fresh rack.';
  }
}

export function tick(match) {
  if (!match.shot) return false;
  const events=stepPhysics(match.balls);
  match.shot.firstContact ??= events.firstContact;
  match.shot.pocketed.push(...events.pocketed);
  if (isMoving(match.balls)) return false;
  resolve(match);
  return true;
}

export function computerShot(match, rng=Math.random) {
  if (!PLAYERS.slice(1).includes(match.turn) || match.shot) return false;
  const targets=match.balls.filter(b=>b.active && b.number).map(b=>b.number);
  let eligible=targets;
  if (match.mode==='cutthroat') eligible=targets.filter(n=>cutthroatGroup(n)!==match.turn);
  if (['9-ball','10-ball'].includes(match.mode)) eligible=[Math.min(...targets)];
  if (match.mode==='8-ball') {
    const own=match.groups.computer;
    eligible=targets.filter(n=>own?group(n)===own:n!==8);
    if (!eligible.length) eligible=targets;
  }
  const shot=chooseShot(match.balls,match.difficulty,rng,eligible,{ballInHand:match.hand});
  match.hand=false;
  if (shot && startShot(match,shot,shot.power,shot.pocketIndex)) return true;
  match.turn='player';
  match.message='Opponent passes.';
  return false;
}

const integer=(n,min,max)=>Number.isInteger(n) && n>=min && n<=max;
const finite=(n,min,max)=>Number.isFinite(n) && n>=min && n<=max;

export function readSave(raw) {
  try {
    const {match,camera,power,calledPocket,version}=JSON.parse(raw);
    if (version!==1 || !Object.hasOwn(MODES,match.mode) ||
      !integer(match.opponent,0,OPPONENTS.length-1) || !integer(match.difficulty,0,5) ||
      !['player','computer','computer2','over'].includes(match.turn) ||
      (match.turn==='computer2' && match.mode!=='cutthroat') ||
      (match.mode==='practice' && match.turn!=='player') ||
      typeof match.hand!=='boolean' || typeof match.message!=='string' || match.message.length>200 ||
      !PLAYERS.every(p=>integer(match.scores?.[p],-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)) ||
      !['player','computer'].every(p=>[null,'solids','stripes'].includes(match.groups?.[p])) ||
      !Array.isArray(match.balls) || match.balls.length!==createRack(match.mode).length ||
      !match.balls.every((b,i)=>b.number===i && typeof b.active==='boolean' &&
        finite(b.x,0,1000) && finite(b.y,0,560) && finite(b.vx,-50,50) && finite(b.vy,-50,50) &&
        (b.pocketIndex===undefined || integer(b.pocketIndex,0,5))) ||
      !['hall','overhead','end'].includes(camera) || !integer(power,10,100) || !integer(calledPocket,0,5)) return null;
    const shot=match.shot;
    const max=match.balls.length-1;
    if (shot===null ? !match.balls[0].active :
      match.hand || match.turn==='over' || shot.shooter!==match.turn || !integer(shot.calledPocket,0,5) ||
      !integer(shot.lowestBallAtStart,1,max) || !(shot.firstContact===null || integer(shot.firstContact,1,max)) ||
      !Array.isArray(shot.pocketed) || shot.pocketed.length>max+1 ||
      !shot.pocketed.every(n=>integer(n,0,max) && !match.balls[n].active) ||
      new Set(shot.pocketed).size!==shot.pocketed.length) return null;
    return {match,camera,power,calledPocket};
  } catch {
    return null;
  }
}
