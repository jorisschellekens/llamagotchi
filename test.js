/* Run with Node.js (no installation required): node test.js */
"use strict";
const assert = require("node:assert/strict");
const B = require("./brain.js");

const random = B.seededRandom(442);
const brain = new B.NeuralPolicy(null, random);
brain.practice(10000, random);
assert.equal(brain.ready, true);
assert.equal(brain.inputSize, 11);
assert.equal(brain.outputSize, B.actions.length);

// The learned policy should respond to distinct low needs, rather than always
// choosing the same action. All other needs are comfortably satisfied.
const neutral = [.5,.5,.5,.5,.5];
const expected = ["graze", "drink", "nap", "groom", "play"];
expected.forEach((action, index) => {
  const state = [.9,.9,.9,.9,.9,.51];
  state[index] = .25;
  assert.equal(B.actions[brain.choose(state, neutral).index].id, action);
});

// Identical wellbeing, different personalities: different learned decisions.
const state = [.95,.95,.95,.95,.95,.5];
const introvert = [.5,.5,0,.6,.3];
const extrovert = [.5,.5,1,.6,.3];
assert.equal(B.actions[brain.choose(state, introvert).index].id, "alone");
assert.equal(B.actions[brain.choose(state, extrovert).index].id, "visit");
assert.ok(B.companyTarget(introvert) < B.companyTarget(extrovert));
const quiet = B.actions.find(a => a.id === "alone");
const visit = B.actions.find(a => a.id === "visit");
const score = (a,p) => B.reward(state,B.transition(state,p,a),p,a);
assert.ok(score(quiet,introvert)>score(visit,introvert));
assert.ok(score(visit,extrovert)>score(quiet,extrovert));

// A long idle session is still safe. There is no death or game-over state.
const afterIdle=B.drift(B.initialStats,864000);
assert.ok(afterIdle.slice(0,5).every(value=>value>=.23));
assert.ok(afterIdle.every(value=>value>=0 && value<=1));

// Online experience updates network weights; serialized weights round-trip.
const beforeWeights=JSON.stringify(brain.serialize().w1);
const choice=brain.choose(B.initialStats,B.initialTraits);
const post=B.transition(B.initialStats,B.initialTraits,B.actions[choice.index]);
assert.ok(Number.isFinite(brain.observe(B.initialStats,post,B.initialTraits,choice.index)));
assert.equal(brain.experiences,1);
assert.notEqual(JSON.stringify(brain.serialize().w1),beforeWeights);
const restored=new B.NeuralPolicy(brain.serialize(),B.seededRandom(11));
assert.deepEqual(restored.predict(state,introvert),brain.predict(state,introvert));
assert.equal(restored.experiences,1);

// A long autonomous session stays within stat bounds and improves a low state.
let current=[.25,.25,.25,.25,.25,.5];
const initialUtility=B.utility(current,introvert);
for(let i=0;i<200;i++){
  const choice=brain.choose(current,introvert,false);
  const next=B.transition(current,introvert,B.actions[choice.index]);
  brain.observe(current,next,introvert,choice.index);
  current=B.drift(next,3);
  assert.ok(current.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
}
assert.ok(B.utility(current,introvert)>initialUtility+1);
console.log("Passed: architecture, five care needs, personality-dependent action values, no-stress bounds, online training, persistence, and autonomous simulation.");
