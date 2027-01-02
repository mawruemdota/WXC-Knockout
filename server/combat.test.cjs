// Run with node server/combat.test.cjs from a checkout. No dependencies.
const path=require('node:path');
const assert=require('node:assert/strict'),fs=require('fs'),code=fs.readFileSync(path.join(__dirname,'room.mjs'),'utf8').split('// One active private room')[0];
const {Match,basicMove,skillsByStyle,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}=Function(code+';return {Match,basicMove,skillsByStyle,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}')();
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
  assert.ok((key==='heavy'?times[0]===times[1]:times[0]<times[1])&&times[1]<times[2],id+' '+key+' '+times)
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
  const a=({120:512,510:2048})[t]|| (t%6===0?16:t%53===0?32:t%97===0?256:0)|2,b=t%170===0?256:t%60<10?4:1;
  netFrame(server,a,b);engine.netFrame(local,a,b);
  if(t%47===0)assert.equal(JSON.stringify(server),JSON.stringify(local));
 }
 assert.equal(JSON.stringify(server),JSON.stringify(local))
}
console.log('PASS deterministic server/client simulation, 17500 ticks')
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
  if(key==='heavy')assert(hits.length>=2,'Guard should not stop repeated heavies for '+id);
  else assert.equal(hits.length,1,'Repeated '+key+' did not leave a guard window for '+id)
 }
}
console.log('PASS',verified,'mixed paths in center and corners,',rapid,'rapid input patterns')
const active=['owa','julz','rappy','axl','cermike'];
assert.deepEqual(Object.keys(skillsByStyle),active);
assert.deepEqual(Object.keys(strings).sort(),[...active].sort());
assert.deepEqual(Function(shared+';return styles')(),active);
const expected={
 owa:['roar','bassCharge','hotcake'],
 julz:['crucifix','xRush','sanctuary'],
 rappy:['coin','payday','pickpocket'],axl:['fault','rockRoll','seismic'],
 cermike:['moonSlash','whirlwind','lantern']
};
for(const [id,book] of Object.entries(expected))for(const side of [0,1]){
 const cast=(g,mask)=>netFrame(g,side?0:mask,side?mask:0);
 for(const [i,move] of book.entries()){
  const {g,a,b,out}=setup(id,side,500);
  a.hp=110;
  const start=a.x;
  cast(g,512<<i);
  assert.deepEqual(out,[move]);assert.deepEqual(a.cool,[300,480,720].map((n,j)=>i===j?n:0));
  for(let t=0;t<120;t++)cast(g,512<<i);
  assert.deepEqual(out,[move],id+' repeated');
  if(i===1){assert(Math.abs(a.x-start)>180,id+' dash');assert(b.hp<150,id+' impact')}
  if(move==='lantern')assert(a.ward&&a.hp>110);
  if(move==='hotcake')assert.equal(a.hp,122);
  const close=setup(id,side);
  cast(close.g,512<<i);for(let t=0;t<65;t++)cast(close.g,0);
  if(i===0)assert(close.b.hp<150,id+' damage');
 }
 for(const [mask,delay,range,hp] of [[16,5,235,145],[256,10,295,140],[32,17,415,136]]){
  const {g,a,b}=setup(id,side,range);
  cast(g,mask);for(let t=1;t<delay-1;t++)cast(g,0);
  assert.equal(b.hp,150);cast(g,0);assert.equal(b.hp,hp,id+' range '+range);
  const miss=setup(id,side,range+26);cast(miss.g,mask);
  for(let t=0;t<60;t++)cast(miss.g,0);
  assert.equal(miss.b.hp,150);
 }
 const {g,a,out}=setup(id,side,520);
 for(const mask of [1,4,2,16])cast(g,mask);
 assert.deepEqual(out,['jab']);assert.deepEqual(a.cool,[0,0,0]);
}
console.log('PASS all 15 skills on both sides, cooldown spam, damage, dash and defense, three attack speeds and ranges');
{
 const {step,g,a,b}=setup('julz',0);
 step('light');while(!g.stop)step();
 step('skill1');assert(a.pendingSkill);for(let f=0;f<14;f++)step();assert.equal(a.move,'crucifix');
 const pending=setup('julz',0);pending.step('heavy');pending.step('skill2');assert.equal(pending.a.pendingSkill,2);
 pending.g.hit(pending.b,pending.a,'jab');for(let k=0;k<90;k++)pending.step();
 assert.deepEqual(pending.out,['keyboard']);
}
for(const [id,book] of Object.entries(expected))for(const block of [false,true]){
 const {step,g,a,b,out}=setup(id,0,id==='cermike'?620:id==='owa'?540:200);
 b.power=50;
 const slot=({owa:1,cermike:0})[id]??2,key=book[slot],m=techniques[key];
 g.advance([{press:['skill'+(slot+1)]},{guard:block}]);
 for(let f=1;f<(id==='cermike'?48:id==='julz'?35:m.startup);f++)step(null,false,block);
 assert.deepEqual(out,[key]);assert.equal(g.stats[0].attacks,1);
 assert.equal(g.stats[0].skills,Number(!block),id);
 assert.equal(b.hp,150-(block?Number(m.damage>=11):m.damage),id);
 if(id==='rappy'){assert.equal(b.power,block?50:41);assert.equal(a.power,block?0:17.5)}
 if(id==='julz')assert.equal(b.x-a.x,640)
}
{
 const id='axl';
 const {step,g,a,b}=setup(id,0);
 const slot=2,m=techniques[expected[id][slot]];
 g.advance([{press:['skill'+(slot+1)]},{}]);
 for(let f=1;f<m.startup+5;f++){b.y=185;b.vy=0;step()}
 assert.equal(b.hp,138)
}
console.log('PASS cooldown, interruption, frozen frames, new damage, guard, anti-air and meter transfer')
// Drive the guide sequences through the real input mask. Guard from the
// first impact onward so an accidental gap is a test failure.
const examples={julz:'2LH1',cermike:'LLH21',axl:'2LH1',owa:'L21',rappy:'2LH1'};
function button(id,token){
 const recipe=skillsByStyle[id][Number(token)-1];
 return recipe?512<<(Number(token)-1):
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
 const {a,out,g}=play('cermike',0,'LLH21U');
 assert.deepEqual(out,['jab','cross','rising','whirlwind','moonSlash','fivefold']);
 assert.equal(a.uses,1);assert(g.stats[1].blocks>0,'the ultimate still has counterplay')
}
for(const [key,type,ticks] of [['rockRoll','dazed',24],['pickpocket','dazed',24],...['pickpocket','moonSlash','roar','crucifix'].map(k=>[k,'silence',90])]){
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
 g.advance([action==='guard'?{guard:true}:action==='walk'?{dir:1}:action==='motion'?{press:['skill1']}:{press:[action]},{}]);
 assert.deepEqual(a.cool,[0,0,0]);assert.equal(a.uses,2);
 if(action==='guard')assert(a.block);
 else if(action==='walk')assert(a.x>x);
 else if(action==='jump')assert(a.takeoff);
 else assert.equal(a.move,({light:'jab',heavy:'keyboard',alt:'crossKick',motion:'',ult:''})[action]);
 while(a.silence)g.advance([{},{}]);
 netFrame(g,button('julz','1'),0);assert.equal(a.cool[0],300)
}
{
 const {g,a,b}=setup('axl',0,620);
 g.hit(b,a,'rockRoll');a.power=100;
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
for(const [id,path] of Object.entries({axl:'2LHLH1L',julz:'L2LLH1L',cermike:'LLH21LH',owa:'L2LHL1L'})){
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
 assert.equal(run('crucifix',1,-1,true),15);
 assert.equal(run('crucifix',0,3,true),11);
 assert.equal(run('crucifix',1,3,true),13);
 assert.equal(run('crucifix',1,-1,true,true),run('crucifix',-1,-1,true,true));
 assert.equal(run('stoneFinal',0,3,false),19);
 const {g,a,b}=setup(style,0,580);a.items[4]++;b.items[5]++;
 const x=a.x;g.advance([{dir:1},{}]);assert(Math.abs(a.x-x-7.4*1.12)<.001);
 g.hit(a,b,'crucifix');assert.equal(b.silence,63);
 g.hit(a,b,'rockRoll');assert.equal(b.dazed,17);assert.equal(b.stun,21);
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
 for(const pick of [0,1,2,3,4]){
  room.handle(users[0],{t:'pick',pick});assert.equal(users[0].pick,pick);
 }
 for(const pick of [5,6,-1,1.5]){
  room.handle(users[0],{t:'pick',pick});assert.equal(users[0].pick,4);
 }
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
 b.stun=0;g.hit(a,b,'crucifix',2,true);assert.equal(b.hp,166-techniques.jab.damage-2-17);
 assert.equal(b.silence,44);
}
console.log('PASS four consecutive picks, both effects, repeated stacks and one pick per round')
{
 const w=setup('julz',0,950);
 w.step('light');w.step('skill2');for(let n=0;n<90;n++)w.step();
 assert.deepEqual(w.out,['jab']);
 for(const id of Object.keys(strings)){
  const c=setup(id,0,180);
  for(const j of [0,1,2]){
   c.g.stop=0;c.a.stun=c.a.thrown=0;
   c.a.silence=15;c.step('skill'+(j+1));
   assert.equal(c.a.move,'');assert.deepEqual(c.a.cool,[0,0,0]);
  }
 }
}
console.log('PASS whiff recovery and silence across all three slots')
// Skill 3 has priority on the first unfrozen frame, from either seat.
for(const [id,book] of Object.entries(expected))for(const side of [0,1]){
 for(const source of ['heavy','skill2','ult','jab','rockRoll','trade']){
  const {a,b,g,step,out}=setup(id,side,220);
  if(['heavy','skill2','ult'].includes(source)){
   a.power=100;step(source);assert(a.move);
  }else if(source==='trade'){
   step('light');while(!g.stop)step();
  }else g.hit(b,a,source);
  step('skill3');while(g.stop)step();if(a.defend)step();
  assert.equal(a.move,book[2],id+' from '+source);
  assert(!a.stun&&!a.dazed&&!a.thrown&&!a.pendingUlt&&!a.follow&&!a.freezeKey);
  assert.equal(a.cool[2],720);
  if(source==='ult'){assert.equal(a.uses,1);assert.equal(a.power,0)}
  if(source==='skill2')assert.equal(a.cool[1],479);
  step('skill3');assert.equal(out.filter(x=>x===book[2]).length,1);
 }
 for(const corner of [false,true]){
  const {a,b,g,step}=setup(id,side,200);
  if(corner){b.x=side?-570:2170;a.x=b.x-a.face*200}
  const start=a.x,dir=a.face;
  a.hp=100;b.power=50;step('skill3');
  if(id==='rappy'){assert.equal(a.face,-dir);assert.equal(a.x-b.x,170*dir)}
  for(let t=1;t<10;t++)step();
  if(id==='julz'||id==='owa')assert.equal((start-a.x)*dir,id==='owa'?275:440);
  if(id==='axl'){
   while(a.age<60){
    g.hit(b,a,'crucifix');assert.equal(a.hp,100);assert.equal(a.silence,0);step()
   }
   assert.equal(b.hp,150);step();assert.equal(b.hp,138);assert.equal(a.age,61);
   while(g.stop)step();
   step();g.hit(b,a,'jab');assert.equal(a.hp,95)
  }
  for(let j=0;j<60;j++)step();
  if(id==='rappy')assert(b.power<50&&a.power>=12);
  if(id==='julz')assert.equal(b.hp,143);
  if(id==='owa')assert.equal(a.hp,112)
 }
}
{
 const {g,a,b,step}=setup('cermike');
 a.hp=100;step('skill3');for(let k=1;k<=420;k++)step();
 assert.equal(a.hp,112);assert.equal(a.ward.hp,3);
 g.hit(b,a,'jab');assert.equal(a.ward.hp,2);assert.equal(a.hp,111);
 while(g.stop||a.stun)step();
 g.shots.push({owner:1,x:a.x+25,dir:-1,y:232,move:'crucifix',travel:0});step();
 assert.equal(a.silence,90);assert.equal(a.ward.hp,1);assert.equal(a.hp,102);
 while(g.stop||a.stun)step();
 g.shots.push({owner:1,x:a.x,dir:-1,y:20,stone:true,move:'stoneDrop',travel:15});step();
 assert.equal(a.ward,null);assert.equal(a.hp,93);assert(a.stun>0);
 while(g.stop||a.stun)step();
 g.hit(b,a,'jab');assert.equal(a.hp,88);
}
console.log('PASS reactive defense on both sides, attack cancels, hitstop, stun, stone timing, retreat, blink and ward charges')
for(const map of ['random','court']){
 const cfg=[{style:'axl'},{style:'owa'}];
 const g=onlineMatch(cfg,{map},51),mirror=engine.onlineMatch(cfg,{map},51);
 let last=null;
 for(let i=0;i<15;i++){
  for(const sim of [g,mirror])sim.reset();
  for(let j=0;j<95;j++){
   assert.equal(g.phase,'intro');assert.equal(g.roundMap,last);
   netFrame(g,0,0);engine.netFrame(mirror,0,0)
  }
  assert.equal(g.phase,'fight');assert.equal(g.roundMap,mirror.roundMap);
  if(map==='random'){assert(g.roundMap);assert.notEqual(g.roundMap,last)}
  else assert.equal(g.roundMap,null);
  last=g.roundMap;
 }
}
console.log('PASS maps concealed through intro, fresh on each round, fixed map unchanged, browser and server agree')

// Skill balance and status regressions, including meter caps and the Eclipse lock.
for(const [move,power] of Object.entries({rockRoll:12,seismic:12,crucifix:13,xRush:15,payday:16,pickpocket:10}))
 assert.equal(techniques[move].damage,power);
for(const side of [0,1]){
 const {a,b,g}=setup('julz',side);
 g.hit(a,b,'jab');
 assert.equal(a.power,3.58);assert.equal(b.power,1.95);
 a.power=99;b.power=99;
 g.hit(a,b,'jab');assert.equal(a.power,100);assert.equal(b.power,100);
 a.power=b.power=0;a.shadow=120;b.uses=0;
 g.hit(a,b,'jab');assert.equal(a.power,0);assert.equal(b.power,0);
 const r=setup('rappy',side);
 r.b.items[5]=1;r.g.hit(r.a,r.b,'pickpocket');
 assert.equal(r.b.dazed,17);assert.equal(r.b.silence,63);
 const w=setup('cermike',side);
 w.step('skill3');w.g.rng=()=>.2;
 w.g.resolveAllIn(w.b,w.a);
 assert.equal(w.a.hp,86);assert.equal(w.a.ward.hp,2);
 w.g.rng=()=>.7;w.g.resolveAllIn(w.b,w.a);
 assert.equal(w.b.hp,138);assert.equal(w.a.ward.hp,2);
 const o=setup('owa',side,1150);
 o.a.x=side?1800:-200;o.b.x=o.a.x+1150*o.a.face;
 o.step('skill3');for(let t=1;t<10;t++)o.step();
 assert.equal(Math.abs(o.a.x-o.b.x),1190);
}
console.log('PASS skill tuning, Julz meter, Pickpocket status resistance, ward payout and retreat limits')

// Optional matchup benchmark. Run with node server/combat.test.cjs --balance.
// Pair identical seeds across seats. These results describe CPU play only.
if(process.argv.includes('--balance')){
 const wins=Object.fromEntries(active.map(id=>[id,0]));
 for(const [i,a] of active.entries())for(const b of active.slice(i+1)){
  let won=0;
  for(let seed=500;seed<700;seed++)for(const side of [0,1]){
   let state=0x97aa49f^Math.imul(seed+1,0x9e3779b1);
   const rng=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
   const pair=side?[b,a]:[a,b];
   const game=new Match(pair.map(style=>({style})),()=>{},rng,{toWin:2,seconds:99});
   for(let tick=0;tick<70000&&!game.finished;tick++)game.advance([null,null]);
   assert(game.finished);
   wins[pair[game.winner]]++;
   if(game.winner===side)won++;
  }
  console.log(a,b,won,400-won);
 }
 console.log('CPU wins out of 1600 matches per fighter',wins);
}

for(const style of Object.keys(strings))for(const side of [0,1]){
 for(const [route,damage] of [['H',14],['LLH',16],['KHLH',16]]){
  const {g,a,b}=setup(style,side),move=basicMove(style,route);
  a.move=move;a.route=route;a.cast=1;b.block=true;
  g.hit(a,b,move);
  assert.equal(b.hp,150-damage);
  assert.equal(a.contact,'hit');assert(!b.block&&b.stun>0);
  assert.equal(g.stats[1-side].blocks,0);assert.equal(g.stats[side].landed,1);
  assert(a.power>0&&b.power>0);
 }
 for(const route of ['K','L','LLLL']){
  const {g,a,b}=setup(style,side);
  b.block=true;g.hit(a,b,basicMove(style,route));
  assert.equal(g.stats[1-side].blocks,1);
 }
 const {g,a,b}=setup(style,side);
 b.barrier=10;b.block=true;g.hit(a,b,basicMove(style,'H'));
 assert.equal(b.hp,146);assert.equal(b.barrier,0);
}
for(const side of [0,1]){
 const {a,b,step}=setup('julz',side,1100);
 a.x=side?1800:-200;b.x=a.x+a.face*1100;
 step('skill3');for(let t=1;t<10;t++)step();
 assert.equal(Math.abs(b.x-a.x),1190);
 const corner=setup('julz',side);corner.a.x=side?2150:-550;
 corner.b.x=corner.a.x+corner.a.face*200;
 corner.step('skill3');for(let t=1;t<10;t++)corner.step();
 assert.equal(corner.a.x,side?2170:-570);
}
console.log('PASS heavy guard bypass, light and medium guard, barrier, retreat spacing and arena limits')
