import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../src/hub.js';
import {POOL} from '../src/questions.js';
import {memoryStorage} from './helpers/worker-env.js';

test('question payload exposes only authored difficulty/version and never answer key',()=>{
  const hub=new Hub({storage:memoryStorage(),now:()=>1000});
  const authored=Object.values(POOL.byId).find(q=>q.category==='ssh-troubleshooting' && q.version && q.difficulty);
  assert.ok(authored);
  const round={n:0,ids:[authored.id],qs:[structuredClone(authored)],order:[[2,0,3,1]],asked:1000};
  const shown=hub.ask(round);
  assert.equal(shown.category,authored.category);
  assert.equal(shown.categoryName,'SSH Troubleshooting');
  assert.equal(shown.difficulty,authored.difficulty);
  assert.equal(shown.version,authored.version);
  assert.deepEqual(shown.answers,[2,0,3,1].map(i=>authored.answers[i]));
  for(const field of ['right','correct','explain','source','order','id'])assert.equal(Object.hasOwn(shown,field),false);
  for(const metadata of [{},{difficulty:9,version:' '},{difficulty:'1',version:123}]){
    const {difficulty,version,...legacy}=authored;
    round.qs=[{...legacy,...metadata}];
    const payload=hub.ask(round);
    assert.equal(Object.hasOwn(payload,'difficulty'),false);
    assert.equal(Object.hasOwn(payload,'version'),false);
  }
});
test('uncertainty does not penalize points and survives retries and feedback resume',async()=>{
  const storage=memoryStorage(),hub=new Hub({storage,now:()=>1000,rng:()=>0.4});
  const a='100000000000000001',b='100000000000000002';
  const startA=await hub.start(a,'Alice','ssh-troubleshooting');
  const startB=await hub.start(b,'Bob','ssh-troubleshooting');
  const rawA=await storage.get('round:'+startA.round),rawB=await storage.get('round:'+startB.round);
  const pickA=rawA.order[0].indexOf(0),pickB=rawB.order[0].indexOf(0);
  const confident=await hub.answer(a,startA.round,0,pickA,false);
  const unsure=await hub.answer(b,startB.round,0,pickB,true);
  assert.equal(confident.correct,true);assert.equal(unsure.correct,true);
  assert.equal(unsure.points,confident.points);assert.equal(unsure.guess,true);
  assert.ok((await storage.get('miss:'+b)).includes(unsure.id));
  const resumed=await hub.resume(b);
  assert.equal(resumed.feedback.result.guess,true);
  assert.equal(resumed.feedback.question.version,startB.question.version);
  assert.equal(resumed.feedback.question.difficulty,startB.question.difficulty);
  const retry=await hub.answer(b,startB.round,0,pickB,true);
  assert.equal(retry.repeat,true);assert.equal(retry.score,unsure.score);
  assert.equal((await hub.resume(b)).score,unsure.score);
});
