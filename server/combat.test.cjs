// Run with node server/combat.test.cjs from a checkout. No dependencies.
const path=require('node:path');
const assert=require('node:assert/strict'),fs=require('fs'),code=fs.readFileSync(path.join(__dirname,'room.mjs'),'utf8').split('// One active private room')[0];
const {Match,basicMove,skillsByStyle,motionBits,motionFrom,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}=Function(code+';return {Match,basicMove,skillsByStyle,motionBits,motionFrom,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}')();
const setup=(style,side=0,distance=190)=>{
 const g=new Match([{style},{style}]);g.phase='fight';const a=g.players[side],b=g.players[1-side];a.x=b.x-a.face*distance;
 const out=[],hits=[];g.emit=(k,p,v)=>{if(k==='move')out.push(v);if(k==='hit')hits.push([v,p.hp])}
 const step=(key,guard=false,block=false)=>{let z=[{},{}];z[side]={press:key?[key]:[],guard};z[1-side]={guard:block};g.advance(z)};
 return {g,a,b,out,hits,step};
}
let n=0
for(const style of Object.keys(strings))for(const side of [0,1]){
 for(const gap of [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19]){
  const {g,a,b,out,hits,step}=setup(style,side);
  for(let i=0;i<82;i++)step(i%gap===0?'light':null)
  if(out.length!==4||g.stats[side].best!==4)console.log('bad',style,gap,out,hits)
  assert.deepEqual(out,['jab','cross','hook','finish']);assert.equal(g.stats[side].best,4);assert.equal(b.hp,124);n++
 }
 for(const path of [['light','light','heavy'],['light','light','alt']]){
  const {g,a,b,out,hits,step}=setup(style,side);
  let i=0;
  for(let f=0;f<110;f++){const ready=!f||g.stop&&i===out.length;step(ready?path[i++]:null)}
  assert.equal(out.length,path.length);assert.equal(hits.length,path.length);assert.equal(g.stats[side].best,path.length)
 }
}
console.log('PASS',n,'tap tests')
for(const id of Object.keys(strings))for(const side of [0,1]){
 for(const key of ['light','heavy','alt']){
  let times=[];
  for(const [gap,block] of [[182,false],[182,true],[1000,false]]){
   const {g,a,b,step,out}=setup(id,side,gap);
   step(key,false,block);while(a.move&&g.ticks<100)step('',false,block);
   times.push(g.ticks);
  }
  assert.ok(times[0]<times[1]&&times[1]<times[2],id+' '+key+' '+times)
 }
 for(const distance of [173,950]){
  const {g,a,b,out,step}=setup(id,side,distance);
  for(let j=0;j<130;j++) step('light',false,true);
  assert(out.length>=3&&out.every(k=>k==='jab')&&b.hp===150)
 }
 {
  const {g,a,b,step,out}=setup(id,side);
  for(let t=0;t<250;t++)step('skill')
  assert.equal(out.length,0);assert.deepEqual(a.cool,[0,0,0]);
 }
 {
  const {g,a,b,step,out}=setup(id,side);
  step('light');for(let k=0;k<10&&!g.stop;k++)step();assert(g.stop);step('light');assert(a.follow);
  g.hit(b,a,'cross');for(let i=0;i<70;i++)step();assert.deepEqual(out,['jab'])
 }
 {
  const {g,a,b,step,out}=setup(id,side);
  step('light');for(let k=0;k<10&&!g.stop;k++)step();assert(g.stop);step('light');step('light');for(let j=0;j<60;j++)step();
  assert.deepEqual(out,['jab','cross'])
 }
}
assert.deepEqual([0,1,2,3,4,5,6].map(k=>scaledDamage(100,k)),[100,100,90,80,70,60,60]);
console.log('PASS ordered recovery, cooldown, scaling, block and miss, interruption, one buffered tap')
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const shared=html.slice(html.indexOf('// All timing'),html.indexOf("if(typeof module!=='undefined')module.exports={Match"))+html.slice(html.indexOf('// Wire format'),html.indexOf('const net=(()=>'));
const engine=Function(shared+';return {onlineMatch,netFrame}')();
for(const id of Object.keys(strings)){
 const cfg=[{style:id},{style:'julz'}];
 const server=onlineMatch(cfg,{},51),local=engine.onlineMatch(cfg,{},51);
 for(let t=0;t<3500;t++){
  const a=({120:motionBits("LDR")|16,510:motionBits(skillsByStyle[id][2].path)|32})[t]|| (t%6===0?16:t%53===0?32:t%97===0?256:0)|2,b=t%170===0?256:t%60<10?4:1;
  netFrame(server,a,b);engine.netFrame(local,a,b);
  if(t%47===0)assert.equal(JSON.stringify(server),JSON.stringify(local));
 }
 assert.equal(JSON.stringify(server),JSON.stringify(local))
}
console.log('PASS deterministic server/client simulation, 24500 ticks')
for(const id of Object.keys(strings))for(const side of [0,1])for(const end of ['light','heavy','alt']){
 const {g,a,b,step,hits}=setup(id,side);
 b.x=side?-570:2170;a.x=b.x-a.face*170;
 for(let f=0;f<210;f++)step(a.move==='cross'?end:'light',false,f>=5);
 assert.equal(hits.length,end==='light'?4:3,[id,side,end,hits].join(' '));assert(g.stats[1-side].blocks>0)
}
console.log("PASS corner escape for each fighter on both walls")
// Exhaustive grounded paths through four attacks.
// A held guard after the opener catches even one frame of unintended downtime.
const paths=[];
function routes(path){
 if(path.length>=4||['LLH','LLK'].includes(path)){paths.push(path);return}
 for(const button of 'LHK'){
  if(button==='H'&&path.endsWith('H')||button==='K'&&path.endsWith('K'))continue;
  routes(path+button)
 }
}
routes('')
const keyForReverse={light:'L',heavy:'H',alt:'K'};
const keyFor={H:'heavy',L:'light',K:'alt'};
assert.equal(paths.length,39)
let verified=0,rapid=0;
for(const id of Object.keys(strings))for(const side of [0,1]){
 for(const path of paths)for(const corner of [false,true]){
  const {g,a,b,step,hits,out}=setup(id,side);
  if(corner){b.x=side?-570:2170;a.x=b.x-a.face*170}
  let i=0;
  for(let f=0;f<200;f++){
   const next=i<path.length&&(!i||g.stop&&i===out.length);
   // Attempt a fresh chain in the corner. Guard must stop the extra hits.
   const retry=corner&&out.length===path.length?'light':null;
   step(next?keyFor[path[i++]]:retry,false,hits.length>0)
  }
  const label=[id,side,path,corner?'corner':'center',out].join(' ');
  assert.equal(hits.length,path.length,label);
  assert.equal(g.stats[side].best,path.length,label);
  if(!corner)assert.equal(out.length,path.length,label);
  verified++
 }
 for(const path of ['LHK','LKH','HKL','HLK','KLH','KHL','HK','LH','LK']){
  for(let gap=3;gap<=18;gap++){
   const {g,step,hits,out}=setup(id,side);
   for(let t=0;t<135;t++)step(t%gap===0?keyFor[path[t/gap%path.length]]:null,false,hits.length>0);
   assert.equal(g.stats[side].best,4,[id,side,path,gap,out].join(' '));
   rapid++
  }
 }
 for(const key of ['heavy','alt']){
  const {step,hits}=setup(id,side);
  for(let t=0;t<95;t++)step(key,false,hits.length>0);
  assert.equal(hits.length,1,'Repeated '+key+' did not leave a guard window for '+id)
 }
}
console.log('PASS',verified,'mixed paths in center and corners,',rapid,'rapid input patterns')
// Keep expected motions independent of the guide and CPU definition.
const expected={
 marci:['dispose','DL','protect','DR','skyBreak'],
 owa:['roar','DL','hotcake','RDL','bassCharge'],
 tusk:['shards','DR','snowball','RD','frostLock'],
 julz:['crucifix','DR','xRush','RDL','sanctuary'],
 rappy:['coin','DR','payday','RL','pickpocket'],
 axl:['fault','DR','rockRoll','RDL','seismic'],
 cermike:['whirlwind','DL','lantern','DR','moonSlash']
};
const direction=d=>({dir:d==='L'?-1:d==='R'?1:0,guard:d==='D'});
let checks=0;
for(const [id,[first,m2,second,m3,third]] of Object.entries(expected))for(const side of [0,1]){
 for(const [path,key,move] of [['LDR','light',first],[m2,'alt',second],[m3,'heavy',third]]){
  assert.equal(motionFrom(motionBits(path)),path);
  for(const distance of [190,620])for(const gap of [0,1,6,16,27]){
   const {a,b,g,step,out}=setup(id,side,distance);
   const send=input=>g.advance(side?[{},input]:[input,{}]);
   if(!gap)send({motion:path,press:[key]});
   else{
    for(const d of path){send(direction(d));for(let f=1;f<gap;f++)step()}
    step(key);
   }
   const wanted=move==='dispose'&&distance>270?'rebound':move;
   assert.deepEqual(out,[wanted],[id,side,distance,gap,path,out].join(' '));
   const slot=['light','alt','heavy'].indexOf(key);
   assert.deepEqual(a.cool,[300,480,720].map((t,i)=>i===slot?t:0));assert.equal(a.pendingSkill,0);assert.equal(a.command,'');
   for(let f=0;f<100;f++)step();
   assert.equal(a.cool[slot]>0,true);assert.equal(a.move,'');
   send({motion:path,press:[key]});assert.equal(out.at(-1),basicMove(id,keyForReverse[key]));
   checks++;
  }
 }
 for(const sequence of ['LLHK','LLHS','S','LHK','LLLL']){
  const {step,a}=setup(id,side);
  for(const button of sequence){step(keyFor[button]||'skill');for(let f=0;f<10;f++)step()}
  assert.deepEqual(a.cool,[0,0,0]);assert.equal(a.pendingSkill,0);
 }
}
console.log('PASS',checks,'motion inputs across both sides and distances')
for(const issue of ['stale','held','wrong','interrupted','reset','chord','cooldown','early','pending']){
 const {step,g,a,b}=setup('julz',0,600);
 if(issue==='cooldown')a.cool[0]=4;
 if(issue==='pending')step('heavy');
 if(issue==='early')step('light');
 for(const d of issue==='wrong'?'RDL':'LDR')g.advance([direction(d),{}]);
 if(issue==='held'||issue==='stale')for(let f=0;f<27;f++)g.advance([issue==='held'?{dir:1}:{},{}]);
 if(issue==='reset'){g.reset();g.phase='fight'}
 if(issue==='pending'){step('light');assert.equal(a.pendingSkill,1)}
 if(issue==='interrupted'||issue==='pending')g.hit(b,a,'jab');
 if(issue==='chord')g.advance([{press:['light','heavy']},{}]);
 else if(issue!=='early')step('light');
 for(let f=0;f<100;f++)step();
 assert.deepEqual(g.players[0].cool,[0,0,0],issue);
}
{
 const {step,g,a,b}=setup('julz',0);
 step('light');while(!g.stop)step();
 g.advance([{motion:'LDR',press:['light']},{}]);
 assert(a.pendingSkill);for(let f=0;f<14;f++)step();assert.equal(a.move,'crucifix');
}
for(const [id,[,,,,key]] of Object.entries(expected))for(const block of [false,true]){
 const {step,g,a,b,out}=setup(id,0,id==='cermike'?620:id==='owa'?540:200);
 b.power=50;
 const m=techniques[key];
 g.advance([{motion:expected[id][3],press:['heavy']},{guard:block}]);
 for(let f=1;f<(id==='cermike'?48:m.startup);f++)step(null,false,block);
 assert.deepEqual(out,[key]);assert.equal(g.stats[0].attacks,1);
 assert.equal(g.stats[0].skills,Number(!block),id);
 assert.equal(b.hp,150-(block?Number(m.damage>=11):m.damage),id);
 if(id==='rappy'){assert.equal(b.power,block?50:41);assert.equal(a.power,block?0:17.5)}
 if(id==='tusk')assert.equal(b.stun,block?0:48);
 if(id==='julz'){assert.equal(a.barrier,8);assert.equal(a.shieldTime,120)}
}
for(const id of ['axl','marci']){
 const {step,g,a,b}=setup(id,0);
 const m=techniques[expected[id][4]];
 g.advance([{motion:expected[id][3],press:['heavy']},{}]);
 for(let f=1;f<m.startup+5;f++){b.y=185;b.vy=0;step()}
 assert.equal(b.hp,id==='axl'?150:137)
}
console.log('PASS cooldown, interruption, frozen frames, new damage, guard, anti-air and meter transfer')
// Drive the guide sequences through the real input mask. Guard from the
// first impact onward so an accidental gap is a test failure.
const examples={julz:'L213',cermike:'LLH13',axl:'23LH1',owa:'L31',marci:'L3L1',tusk:'3LH1',rappy:'L321'};
function button(id,token){
 const recipe=skillsByStyle[id][Number(token)-1];
 return recipe?motionBits(recipe.path)|({light:16,heavy:32,alt:256})[recipe.button]:
   ({L:16,H:32,K:256,U:128})[token]||0;
}
function play(id,side,path,corner=false){
 const ctx=setup(id,side,190),{a,b,g,hits}=ctx;
 if(corner){b.x=side?-570:2170;a.x=b.x-a.face*180}
 a.power=100;
 let i=0;
 for(let t=0;t<225;t++){
  const input=i===hits.length&&i<path.length?button(id,path[i++]):0;
  const guard=hits.length?4:0;
  netFrame(g,side?guard:input,side?input:guard);
 }
 return ctx;
}
for(const [id,path] of Object.entries(examples))for(const side of [0,1])for(const corner of [false,true]){
 const {g,a,b,hits,out}=play(id,side,path,corner);
 assert.equal(g.stats[side].best,path.length,[id,path,side,corner,out].join(' '));
 assert.equal(out.length,path.length);
 assert.equal(g.stats[side].skills,[...path].filter(k=>Number(k)).length)
}
{
 const {a,out,g}=play('cermike',0,'LLH13U');
 assert.deepEqual(out,['jab','cross','rising','whirlwind','moonSlash','fivefold']);
 assert.equal(a.uses,1);assert(g.stats[1].blocks>0,'the ultimate still has counterplay')
}
for(const [key,type,ticks] of [['rockRoll','dazed',36],['frostLock','dazed',48],['rebound','dazed',36],...['pickpocket','moonSlash','roar','crucifix'].map(k=>[k,'silence',90])]){
 for(const protection of ['none','block','shield']){
  const {g,a,b}=setup('julz');
  b.block=protection==='block';if(protection==='shield')b.barrier=100;
  g.hit(a,b,key);
  assert.equal(b[type],protection==='none'?ticks:0,key+' '+protection)
 }
}
for(const action of ['light','heavy','alt','jump','guard','walk','ult','motion']){
 const {g,a,b}=setup('julz',0,620);a.power=100;
 g.hit(b,a,'roar');while(g.stop||a.stun)g.advance([{},{}]);
 assert(a.silence>0);const x=a.x;
 g.advance([action==='guard'?{guard:true}:action==='walk'?{dir:1}:action==='motion'?{motion:'LDR',press:['light']}:{press:[action]},{}]);
 assert.deepEqual(a.cool,[0,0,0]);assert.equal(a.uses,2);
 if(action==='guard')assert(a.block);
 else if(action==='walk')assert(a.x>x);
 else if(action==='jump')assert(a.takeoff);
 else assert.equal(a.move,({light:'jab',heavy:'keyboard',alt:'crossKick',motion:'jab',ult:''})[action]);
 while(a.silence)g.advance([{},{}]);
 netFrame(g,button('julz','1'),0);assert.equal(a.cool[0],300)
}
{
 const {g,a,b}=setup('tusk',0,620);
 g.hit(b,a,'frostLock');a.power=100;
 while(g.stop||a.dazed>1){
  g.advance([{dir:1,guard:true,press:['ult']},{}]);
  assert(!a.move&&!a.block&&!a.walk);assert.equal(a.uses,2)
 }
}
{
 const {g,a,b,out}=setup('julz',0,750);
 netFrame(g,button('julz','1'),0);
 for(let i=0;i<55;i++)netFrame(g,0,4);
 netFrame(g,button('julz','3'),0);
 assert.deepEqual(a.cool,[300-(g.ticks-1),0,720]);assert.deepEqual(out,['crucifix','sanctuary']);
 while(a.cool[0])netFrame(g,0,0);
 netFrame(g,button('julz','1'),0);assert.equal(a.cool[0],300);assert(a.cool[2]>0)
}
for(const interrupt of [true,false]){
 const {g,a,b,out,step}=setup('julz');
 step('light');step('heavy');step('alt');
 if(interrupt)g.hit(b,a,'jab');
 for(let i=0;i<100;i++)step();
 assert.deepEqual(out,interrupt?['jab']:['jab','keyboard','crossKick'])
}
console.log('PASS guide chains on both sides and walls, ultimate windup, status locks, defense and independent timers')
// A seventh input cannot skip the sixth hit's recovery, even with a
// normal attack queued behind a skill or a different attack button.
for(const [id,path] of Object.entries({tusk:'3LHLH1L',axl:'23LHL1L',julz:'L2LLH1L',cermike:'LLH13LH',owa:'L3LHL1L'})){
 for(const side of [0,1]){
  const {g,out}=play(id,side,path);
  assert.equal(g.stats[side].best,6);
  assert.equal(out.length,6)
 }
}
console.log('PASS six-hit link limit')
// Round shop: both players get exactly one offer per category and one
// selection. Shop ticks must not run the clock or trigger combat.
function intermission(g){
 g.phase='fight';g.players[1].hp=0;g.advance();
 assert.equal(g.phase,'result');
 for(let k=0;k<155;k++)g.advance()
}
{
 const cfg=[{style:'julz'},{style:'axl'}];
 const g=new Match(cfg,()=>{},()=>.1,{toWin:3});
 intermission(g);
 assert.equal(g.shop.time,900);
 assert.deepEqual(g.shop.offers,[[0,2,4],[0,2,4]]);
 for(const buy of [3,-1,.5,'0'])g.advance([{buy},{}]);
 assert.deepEqual(g.shop.picks,[-1,-1]);
 g.advance([{buy:1},{}]);g.advance([{buy:0},{buy:2}]);
 assert.deepEqual(g.shop.picks,[1,2]);
 for(let k=0;k<120;k++)g.advance([{buy:2},{buy:1}]);
 assert.equal(g.phase,'intro');assert.equal(g.round,2);
 assert.equal(g.players[0].hp,160);assert.deepEqual(g.players[0].items,[0,0,1,0,0,0]);
 assert.deepEqual(g.players[1].items,[0,0,0,0,1,0]);
 intermission(g);
 assert.deepEqual(g.shop.offers,[[1,3,5],[1,3,5]]);
 g.advance([{buy:1},{}]);
 for(let k=0;k<1019;k++)g.advance();
 assert.equal(g.round,3);assert.equal(g.players[0].hp,160);
 assert.deepEqual(g.players[0].items,[0,0,1,1,0,0]);
 assert.deepEqual(g.players[1].items,[0,1,0,0,1,0]);
 intermission(g);assert(g.finished&&!g.shop);
 const clean=new Match(cfg);assert.deepEqual(clean.players[0].items,[0,0,0,0,0,0]);
 const show=new Match(cfg,()=>{},()=>.8,{broadcast:true});intermission(show);
 assert.equal(show.shop.time,1800);
 const lab=new Match(cfg,()=>{},()=>.6,{practice:true});lab.rest=110;lab.advance();
 assert.equal(lab.phase,'fight');assert(!lab.shop);
}
for(const style of Object.keys(strings)){
 const run=(move,off,def,skill,guard=false)=>{
  const {g,a,b}=setup(style);if(off>=0)a.items[off]++;if(def>=0)b.items[def]++;b.block=guard;
  g.hit(a,b,move,1,skill);return 150-b.hp
 };
 assert.equal(run('jab',0,-1,false),run('jab',-1,-1,false)+1);
 assert.equal(run('crucifix',1,-1,true),14);
 assert.equal(run('crucifix',0,3,true),10);
 assert.equal(run('crucifix',1,3,true),12);
 assert.equal(run('crucifix',1,-1,true,true),run('crucifix',-1,-1,true,true));
 assert.equal(run('walrus',0,3,false),48);
 const {g,a,b}=setup(style,0,580);a.items[4]++;b.items[5]++;
 const x=a.x;g.advance([{dir:1},{}]);assert(Math.abs(a.x-x-7.4*1.12)<.001);
 g.hit(a,b,'crucifix');assert.equal(b.silence,63);
 g.hit(a,b,'frostLock');assert.equal(b.dazed,34);assert.equal(b.stun,34);
}
console.log('PASS intermissions, picks, accumulation, auto picks and item effects')
{
 // Exercise the actual private room with three mock sockets.
 const Arena=Function(fs.readFileSync(path.join(__dirname,'room.mjs'),'utf8').split('export class Room')[0]+';return Arena')();
 const room=new Arena();
 const users=room.members=[0,1,-1].map(slot=>{
  const events=[];
  return {slot,events,ws:{send:data=>events.push(JSON.parse(data))}}
 });
 const cfg=[{style:'julz'},{style:'owa'}];
 room.phase='fight';room.frame=room.base=0;room.game=onlineMatch(cfg,{},127);
 const g=room.game;
 g.phase='result';g.delay=1;
 const mirror=engine.onlineMatch(cfg,{},127);mirror.phase='result';mirror.delay=1;
 const tick=()=>{
  room.queues=[[65],[66]];room.started=Date.now()-19;
  room.base=room.frame;room.advanceClock();
  const {keys}=users[2].events.filter(x=>x.t==='frames').at(-1);
  for(let k=0;k<keys.length;k+=2)engine.netFrame(mirror,keys[k],keys[k+1]);
  assert.equal(JSON.stringify(mirror),JSON.stringify(g));
 };
 const buy=(p,slot,round=1)=>room.handle(users[p],{t:'buy',seq:room.seq,round,slot});
 tick();
 buy(2,1);buy(0,3);buy(1,0,9);
 assert.deepEqual(room.cart,[-1,-1]);
 buy(0,1);buy(0,0);tick();
 assert.deepEqual(room.cart,[1,-1]);assert.deepEqual(room.snapshot().game.shop.picks,[-1,-1]);
 assert(users.slice(1).every(u=>u.events.every(e=>e.t!=='bought')));
 buy(1,2);tick();assert.deepEqual(g.shop.picks,[1,2]);
 buy(1,0);for(let j=0;j<120;j++)tick();
 assert.equal(g.round,2);assert.equal(g.players[1].hp,154);
 assert.equal(g.players[0].items[2]+g.players[0].items[3],1);assert.equal(g.players[1].items[2]+g.players[1].items[3],0);
}
console.log('PASS hidden PvP purchases, spectator restrictions, client replay and round sync')
for(const style of Object.keys(strings)){
 const cfg=[{style},{style}];
 const g=new Match(cfg,()=>{},()=>.2,{toWin:3});
 // Force a 2-2 split. Both of these builds collect four items in one category.
 for(let round=1;round<=4;round++){
  g.phase='fight';g.players[round%2].hp=0;
  for(let t=0;t<156;t++)g.advance();
  assert.deepEqual(g.shop.offers[0].map(id=>id>>1),[0,1,2]);
  g.advance([{buy:0},{buy:2}]);
  for(let t=0;t<120;t++)g.advance([{buy:1},{buy:0}]);
  for(const p of g.players)assert.equal(p.items.reduce((a,b)=>a+b),round);
 }
 const [a,b]=g.players;
 assert.deepEqual(a.items,[2,2,0,0,0,0]);assert.deepEqual(b.items,[0,0,0,0,2,2]);
 assert.equal(b.hp,166);
 g.hit(a,b,'jab',1,false);assert.equal(b.hp,166-techniques.jab.damage-2);
 b.stun=0;g.hit(a,b,'crucifix',2,true);assert.equal(b.hp,166-techniques.jab.damage-2-16);
 assert.equal(b.silence,44);
}
console.log('PASS four consecutive picks, both effects, repeated stacks and one pick per round')
