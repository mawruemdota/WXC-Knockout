// Run with node server/combat.test.cjs from a checkout. No dependencies.
const path=require('node:path');
const assert=require('node:assert/strict'),fs=require('fs'),code=fs.readFileSync(path.join(__dirname,'room.mjs'),'utf8').split('// One active private room')[0];
const {Match,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}=Function(code+';return {Match,releaseAt,strings,scaledDamage,techniques,onlineMatch,netFrame}')();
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
 for(const path of [['light','light','heavy'],['light','light','alt'],['light','light','skill'],['heavy','skill'],['light','skill']]){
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
  assert.equal(out.length,1);assert(a.cool>0);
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
  const a=(t%6===0?16:t%53===0?32:t%97===0?64:0)|2,b=t%170===0?64:t%60<10?4:1;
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
// Exhaustive grounded paths through four attacks, including skill endings.
// A held guard after the opener catches even one frame of unintended downtime.
const paths=[];
function routes(path){
 if(path.length>=4||['LLH','LLK'].includes(path)||path.endsWith('S')){paths.push(path);return}
 for(const button of 'LHKS'){
  if(button==='S'&&!path||button==='H'&&path.endsWith('H')||button==='K'&&path.endsWith('K'))continue;
  routes(path+button)
 }
}
routes('')
const keyFor={H:'heavy',L:'light',K:'alt',S:'skill'};
assert.equal(paths.length,64)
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
