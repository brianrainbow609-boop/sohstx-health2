import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectAnimationFrame } from './animation-timing.mjs';
import { scaledCooldown } from './combat-timing.mjs';
import { motionFrame, motions } from '../../tire-shots-rival/motion.mjs';
import { restoreProgress } from '../../tire-shots-rival/combat.mjs';

test('shared combat timing retains Rivals values', () => {
  assert.equal(scaledCooldown(700,55,1,120),645);
  assert.equal(scaledCooldown(700,55,100,120),120);
  assert.throws(() => scaledCooldown(700,55,NaN,120));
});
test('shared animation loops and clamps', () => {
  assert.equal(selectAnimationFrame({fps:10,frameCount:8,elapsedMs:900}),1);
  assert.equal(selectAnimationFrame({fps:10,frameCount:8,elapsedMs:900,loop:false}),7);
  assert.throws(() => selectAnimationFrame({fps:0,frameCount:8,elapsedMs:0}));
});
test('Rivals animation timing matches original algorithm', () => {
  for (const [action,{fps,loop}] of Object.entries(motions)) {
    for (const elapsed of [-100,0,80,250,1000,2500]) {
      const step=Math.floor(Math.max(0,elapsed)*fps/1000);
      assert.equal(motionFrame(action,elapsed),loop?step%8:Math.min(step,7));
    }
  }
});
test('legacy Rivals save fields and fighter selection remain valid', () => {
  const roster=[{id:'hector'},{id:'erasmo'}];
  const saved={points:42,wins:4,losses:2,round:3,strength:2,speed:3,accuracy:4,me:'hector',enemy:'erasmo'};
  assert.deepEqual(restoreProgress(saved,roster),saved);
});
