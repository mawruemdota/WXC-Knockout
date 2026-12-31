// Run with node server/combat.test.cjs from a checkout. No dependencies.
const path=require('node:path');
const assert=require('node:assert/strict'),fs=require('fs'),code=fs.readFileSync(path.join(__dirname,'room.mjs'),'utf8').split('// One active private room')[0];
const {Match,skillsByStyle,motionBits,motionFrom,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}=Function(code+';return {Match,skillsByStyle,motionBits,motionFrom,alternate,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}')();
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
  assert.equal(out.length,0);assert.equal(a.cool,0);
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
   assert.equal(a.cool,300);assert.equal(a.pendingSkill,0);assert.equal(a.command,'');
   for(let f=0;f<100;f++)step();
   assert.equal(a.cool>0,true);assert.equal(a.move,'');
   send({motion:'LDR',press:['light']});assert.equal(out.at(-1),'jab');
   checks++;
  }
 }
 for(const sequence of ['LLHK','LLHS','S','LHK','LLLL']){
  const {step,a}=setup(id,side);
  for(const button of sequence){step(keyFor[button]||'skill');for(let f=0;f<10;f++)step()}
  assert.equal(a.cool,0);assert.equal(a.pendingSkill,0);
 }
}
console.log('PASS',checks,'motion inputs across both sides and distances')
for(const issue of ['stale','held','wrong','interrupted','reset','chord','cooldown','early','pending']){
 const {step,g,a,b}=setup('julz',0,600);
 if(issue==='cooldown')a.cool=4;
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
 assert.equal(g.players[0].cool,0,issue);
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
