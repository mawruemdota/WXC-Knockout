// All timing and distances use 60 Hz simulation ticks and stage units.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const MAX_HP=150,ULT_START=30,ULT_LIMIT=2,SHADOW_TIME=8*60,SHADOW_DAMAGE=1.75;
function charging(p){return !!techniques[p.move]?.super&&p.age<techniques[p.move].startup}
function channeling(p){return p.move==='fivefold'?p.age<ULT_START+20:p.move==='monuments'?p.age<ULT_START+32:(p.move==='unleash'||p.move==='thunder')&&p.age<ULT_START+24}
function gainMeter(p,points){
 if(!p.shadow&&p.uses>0)p.power=Math.min(100,Math.round((p.power+points)*100)/100);
}
const alternate={cermike:'lowCut',axl:'heelStrike',rappy:'cashKick',julz:'crossKick',marci:'snapKick',owa:'bigBoot',tusk:'walrusKick'};
const altNames={lowCut:'Low Cut',cleave:'Overhead Cut',whirlwind:'Crimson Spin',lantern:'Healing Ward',fivefold:'Fivefold Flash',heelStrike:'Stone Kick',cashKick:'Cash Kick',crossKick:'Cross Kick',snapKick:'Snap kick',bigBoot:'Big boot',walrusKick:'Walrus Kick'};
const lights=['jab','cross','hook','finish'];
const heavyByStyle={marci:'smash',owa:'drive',tusk:'axe',julz:'keyboard',cermike:'cleave',axl:'baton',rappy:'cashSlap'};
const attackKey={light:'L',heavy:'H',alt:'K'};
const linkButtons=['light','heavy','alt'];
// Absolute screen directions. The same recipes drive combat, the CPU,
// prompts, touch highlights, and every input layout in the fighter guide.
const COMMAND_GAP=27; // 450 ms between taps. Hit pauses suspend the timer.
function loadout(first,second,secondPath,third,thirdPath){
 return [
  {move:first,path:'LDR',button:'light'},
  {move:second,path:secondPath,button:'alt'},
  {move:third,path:thirdPath,button:'heavy'}
 ];
}
const skillsByStyle={
 marci:loadout('dispose','protect','DL','skyBreak','DR'),
 owa:loadout('roar','hotcake','DL','bassCharge','RDL'),
 tusk:loadout('shards','snowball','DR','frostLock','RD'),
 julz:loadout('crucifix','xRush','DR','sanctuary','RDL'),
 rappy:loadout('coin','payday','DR','pickpocket','RL'),
 axl:loadout('fault','rockRoll','DR','seismic','RDL'),
 cermike:loadout('whirlwind','lantern','DL','moonSlash','DR')
};
// Timers advance on active match frames, never on hitstop or pause.
const COOLDOWN=[300,480,720],LINK_LIMIT=6;
const statusMoves={
 rockRoll:{stun:36},rebound:{stun:36},frostLock:{stun:48},
 roar:{silence:90},crucifix:{silence:90},moonSlash:{silence:90},pickpocket:{silence:90}
};
function available(p,slot){
 return !p.silence&&!p.cool[slot-1]&&!(slot===2&&p.style==='cermike'&&p.ward);
}
function ultReady(p){return !p.silence&&!p.shadow&&p.uses>0&&p.power>=100}
function canSpecial(p){
 return !p.capped&&p.contact==='hit'&&(!!p.route||p.skillCast)&&p.move!=='dispose'&&p.age-p.hitAge<=18;
}
function fromSkill(p){
 return p.skillCast&&canSpecial(p)&&p.age-p.hitAge<=14;
}
function canFinish(p){return p.combo>=2&&canSpecial(p)&&ultReady(p)}
function resetCommand(p){
 p.command='';p.commandTime=p.pendingSkill=p.cpuCommand=p.cpuWait=p.cpuSkill=0;
}
function skillReady(p){
 if(!p.command||p.stun||p.thrown||p.pendingSkill||p.capped)return 0;
 const index=skillsByStyle[p.style].findIndex(s=>s.path===p.command);
 if(index<0||!available(p,index+1)||index>0&&(p.y||p.takeoff))return 0;
 return index+1;
}
function readCommand(p,input,freeze=false){
 // Releasing a direction does not count as another press. The browser also
 // records ordered taps between frames, including a quick roll on a phone.
 const held=(input?.dir<0?1:input?.dir>0?2:0)|(input?.guard?4:0);
 const edge=held&~p.heldDirs;p.heldDirs=held;
 if(p.stun||p.thrown||p.silence||p.capped){resetCommand(p);return}
 if(p.pendingSkill||p.pendingUlt)return;
 if(p.contact==='guard'||p.move&&!p.route&&!(p.skillCast&&techniques[p.move].damage&&p.move!=='dispose')){p.command='';p.commandTime=0;return}
 const taps=input?.motion??((edge&1?'L':'')+(edge&2?'R':'')+(edge&4?'D':''));
 const book=skillsByStyle[p.style];
 for(const d of taps){
  // Ignore stick jitter while crossing a diagonal. Keep the longest
  // possible prefix so changing direction can start a different command.
  if(p.command.endsWith(d))continue;
  p.command+=d;
  while(p.command&&!book.some(s=>s.path.startsWith(p.command)))p.command=p.command.slice(1);
  p.commandTime=p.command?COMMAND_GAP:0;
 }
 const keys=input?.press;
 if(!keys?.length){
  if(!freeze&&!taps&&p.commandTime&&!--p.commandTime)p.command='';
  return;
 }
 const ready=skillReady(p);
 p.command='';p.commandTime=0;
 // An ultimate is only committed on an explicit press after a second hit.
 if(keys.length===1&&keys[0]==='ult'&&canFinish(p)){
  p.follow=p.freezeKey=null;p.pendingUlt=true;return;
 }
 if(ready&&keys.length===1&&keys[0]===book[ready-1].button){
  p.pendingSkill=ready;
  p.follow=p.freezeKey=null;
 }
}
function skillRelease(p){
 return !p.move||canSpecial(p)&&p.age>=p.hitAge+3;
}
// Basic links can store a second distinct button. Only one skill may be pending.
// A hit pause suspends the window, but still accepts input from either player.
const LINK={buffer:9,close:22};
const heavyMoves=new Set(Object.values(heavyByStyle));
const lightStage={jab:0,cross:1,hook:2,finish:3};
const strings={
 julz:['Jab','Cross','Body hook','Power uppercut'],
 cermike:['Thrust','Reverse cut','Low slash','Rising cut'],
 rappy:['Cash slap','Backhand','Coin flick','Cash burst'],
 axl:['Staff jab','Side swing','Low sweep','Ground slam'],
 marci:['Punch','Elbow','Knee','Power punch'],
 owa:['Palm strike','Body blow','Elbow','Big boot'],
 tusk:['Jab','Axe handle','Axe sweep','Ice uppercut']
};
// Track accepted attacks, independent of the HUD hit count (projectiles can
// land mid-string). The two classic shortcuts still finish on the third hit.
function endsRoute(route){
 return route.length>=4||route==='LLH'||route==='LLK';
}
function basicMove(style,route){
 const key=route.at(-1);
 if(key==='L')return lights[route.length-1];
 if(key==='H')return endsRoute(route)?'rising':heavyByStyle[style];
 if(key==='K')return alternate[style];
}
function routePower(move,route){
 const power=techniques[move].damage;
 if(route.length<2||endsRoute(route))return power;
 // Shorter swings in the middle keep a fast chain from dealing four full heavies.
 return route.endsWith('H')?Math.min(9,power):route.endsWith('K')?Math.min(8,power):power;
}
function linkSource(p){return !p.capped&&(!!p.route&&!endsRoute(p.route)||fromSkill(p))}
function releaseAt(p){
 return p.move in lightStage?techniques[p.move].startup+9:techniques[p.move].startup+6;
}
function linkEnd(p){return p.skillCast?p.hitAge+14:p.move in lightStage?LINK.close:releaseAt(p)+6}
function canLink(p){
 return !p.pendingSkill&&!p.pendingUlt&&p.confirmed&&!p.follow&&linkSource(p)&&p.age<=linkEnd(p);
}
function accepts(p,key){
 if(!linkSource(p))return false;
 if(key==='skill')return false;
 return key==='light'||(key==='heavy'||key==='alt')&&!p.route.endsWith(attackKey[key]);
}
function actionEnd(p){
 const m=techniques[p.move];
 if(!m||m.super||!m.damage)return m?.end||0;
 if(p.capped)return Math.max(m.end,p.hitAge+Math.max(34,statusMoves[p.move]?.stun||0));
 // Recovery on a clean hit is shorter. Keep finishers punishable.
 if(p.route?.endsWith('K')&&endsRoute(p.route))return m.end+(p.contact==='hit'?0:p.contact==='guard'?2:4);
 if(p.move==='finish'||p.move==='rising'){
  // A cornered rival must stand and be able to guard before another jab.
  const landing=p.move==='rising'?14:5;
  return m.end+landing+(p.contact==='hit'?0:p.contact==='guard'?2:4);
 }
 return m.end+(p.contact==='hit'?-5:p.contact==='guard'?-2:2);
}
function scaledDamage(damage,prior){
 return Math.round(damage*([100,100,90,80,70][prior]??60)/100);
}
function impactStop(move,blocked){
 if(blocked)return 2;
 if(move==='fivefold')return 1;
 if(['stoneDrop','unleash','thunder'].includes(move))return 2;
 if(techniques[move].super)return 9;
 if(move==='finish'||move==='rising')return 6;
 if(move==='jab'||move==='cross')return 2;
 return techniques[move].damage>=11?5:3;
}
function cancelAt(p,key){
 if(p.skillCast)return p.hitAge+4;
 if(key==='alt'||key==='heavy')return techniques[p.move].startup+(p.move in lightStage?5:4);
 return releaseAt(p);
}
function bufferPress(p,input){
 if(p.pendingSkill||p.pendingUlt||!input?.press?.length||p.stun||p.thrown||!linkSource(p)||p.contact==='guard'||p.age>linkEnd(p))return;
 if(!p.confirmed&&p.age>=techniques[p.move].startup+4)return;
 // Preserve the next two distinct inputs in order. Each handoff still
 // checks contact, so nothing later in the string fires on block or miss.
 if(p.follow){
  const path=p.route+attackKey[p.follow.key],next=input.press[0];
  if(input.press.length===1&&linkButtons.includes(next)&&next!==p.follow.key&&!p.follow.next&&!endsRoute(path))
   p.follow.next={key:next,guard:!!input.guard};
  return;
 }
 const key=linkButtons.find(k=>input.press.includes(k)&&!p.route.endsWith(attackKey[k])&&accepts(p,k))
  ||input.press.find(k=>accepts(p,k));
 if(!key||key==='light'&&p.route.endsWith('L')&&p.age<2)return;
 p.follow={key,guard:!!input.guard};
}
// Weights are per thousand. Keep the display, simulation and tests in sync.
const allInTable=[
 {key:'jackpot',weight:1,label:'Jackpot',effect:'Instant round KO'},
 {key:'big',weight:440,label:'Big win',effect:'68 damage',damage:68},
 {key:'small',weight:250,label:'Small win',effect:'20 damage',damage:20},
 {key:'loss',weight:70,label:'Bust',effect:'Lose 12 HP',damage:12,self:true},
 {key:'heal',weight:100,label:'Cashback',effect:'Heal up to 32 HP',heal:32,self:true},
 {key:'stun',weight:100,label:'Dazed rival',effect:'Stun rival for 1.5 s',stun:90},
 {key:'backfire',weight:39,label:'Backfire',effect:'Stun yourself for 0.5 s',stun:30,self:true}
];
function rollAllIn(rng){
 let n=Math.floor(rng()*1000);
 for(const r of allInTable){if(n<r.weight)return r;n-=r.weight}
 throw Error('Invalid roll');
}
const techniques={
 skyBreak:{name:'Sky Break',startup:9,end:34,range:254,damage:13,push:67,stun:28,step:65,lift:18,height:330},
 bassCharge:{name:'Bass Charge',startup:21,end:47,range:212,damage:16,push:235,stun:23,step:458},
 frostLock:{name:'Frost Lock',startup:17,end:39,range:285,damage:9,push:12,stun:48,step:49},
 sanctuary:{name:'Sanctuary',startup:10,end:32,range:293,damage:7,push:168,stun:16,step:0,radial:true},
 pickpocket:{name:'Pickpocket',startup:11,end:34,range:245,damage:10,push:30,stun:19,step:90},
 seismic:{name:'Seismic Slam',startup:20,end:46,range:420,damage:15,push:70,stun:26,step:0,lift:12,radial:true,height:42},
 moonSlash:{name:'Moon Slash',startup:15,end:42,range:0,damage:13,push:99,stun:20,step:0,shot:true,reach:820},

 cleave:{startup:14,end:38,range:295,damage:14,push:114,stun:19,step:49},
 lowCut:{startup:10,end:31,range:268,damage:10,push:85,stun:17,step:38},
 whirlwind:{startup:12,end:37,range:308,damage:17,push:135,stun:23,step:88},
 lantern:{startup:18,end:40,range:0,damage:0,push:0,stun:0,step:0},
 fivefold:{startup:ULT_START,end:ULT_START+49,range:325,damage:8,push:0,stun:12,step:0,super:true},
 lastCut:{damage:10,push:63,stun:18,super:true},

 baton:{startup:13,end:38,range:276,damage:14,push:100,stun:20,step:54},
 heelStrike:{startup:11,end:34,range:279,damage:11,push:91,stun:18,step:33},
 fault:{startup:14,end:43,range:327,damage:12,push:359,stun:23,step:72,lift:7},
 rockRoll:{startup:30,end:52,range:191,damage:14,push:94,stun:21,step:725,lift:10},
 monuments:{startup:ULT_START,end:91,range:0,damage:0,push:0,stun:0,step:0,super:true},
 stoneDrop:{damage:13,push:9,stun:20,super:true},
 stoneFinal:{damage:19,push:160,stun:30,lift:11,super:true},
 cashSlap:{startup:12,end:36,range:270,damage:14,push:106,stun:21,step:58},
 cashKick:{startup:10,end:33,range:284,damage:10,push:98,stun:17,step:28},
 coin:{startup:14,end:43,range:0,damage:12,push:70,stun:18,step:0,shot:true,reach:940},
 payday:{startup:19,end:47,range:239,damage:13,push:118,stun:20,step:365,lift:8},
 allIn:{startup:ULT_START,end:48,range:0,damage:0,push:0,stun:0,step:0,super:true},

 keyboard:{startup:12,end:38,range:267,damage:14,push:94,stun:21,step:63},
 crossKick:{startup:10,end:32,range:288,damage:10,push:80,stun:16,step:25},
 crucifix:{startup:15,end:44,range:0,damage:12,push:82,stun:20,step:0,shot:true,reach:950},
 xRush:{startup:19,end:46,range:237,damage:12,push:114,stun:21,step:378,lift:8},
 eclipse:{startup:ULT_START,end:42,range:310,damage:30,push:33,stun:20,step:330,super:true},
 walrusKick:{startup:12,end:37,range:289,damage:12,push:178,stun:19,step:30,lift:7},
 axe:{startup:13,end:38,range:254,damage:14,push:68,stun:20,step:65},
 shards:{startup:16,end:45,range:0,damage:12,push:61,stun:23,step:0,shot:true,reach:970},
 snowball:{startup:24,end:51,range:229,damage:13,push:82,stun:22,step:500,lift:11},
 walrus:{startup:ULT_START,end:70,range:275,damage:48,push:199,stun:42,step:427,lift:20,super:true},
 snapKick:{startup:8,end:26,range:278,damage:9,push:57,stun:16,step:30},
 bigBoot: {startup:14,end:41,range:310,damage:14,push:150,stun:21,step:36},
 hook:   {startup:7,end:26,range:249,damage:7,push:13,stun:21,step:25},
 finish: {startup:8,end:37,range:266,damage:11,push:154,stun:25,step:39,lift:11},
 hotcake: {startup:39,end:61,range:0,damage:0,push:0,stun:0,step:0},
 roar:    {startup:16,end:44,range:0,damage:13,push:147,stun:23,step:0,shot:true,sonic:true,reach:550},
 thunder: {startup:ULT_START,end:88,range:0,damage:12,push:12,stun:19,step:0,shot:true,sonic:true,reach:1230,super:true},
 echo:    {startup:1,end:1,range:0,damage:21,push:262,stun:32,step:0,shot:true,sonic:true,reach:1230,super:true,lift:14},
 drive:   {startup:14,end:39,range:233,damage:13,push:117,stun:21,step:130},
 smash:   {startup:12,end:31,range:264,damage:12,push:79,stun:21,step:52},
 rising:  {startup:8,end:35,range:259,damage:16,push:116,stun:32,step:53,lift:15},
 dispose: {startup:10,end:41,range:245,damage:13,push:0,stun:34,step:36},
 rebound: {startup:29,end:51,range:256,damage:12,push:47,stun:27,step:475},
 protect: {startup:1,end:12,range:0,damage:0,push:0,stun:0,step:0},
 unleash: {startup:ULT_START,end:79,range:273,damage:7,push:4,stun:12,step:395,super:true},
 pulseHit:{startup:1,end:1,range:310,damage:18,push:234,stun:34,step:0,lift:15,super:true},
 jab:    {startup:5,end:24,range:228,damage:5,push:10,stun:20,step:14},
 cross:  {startup:6,end:25,range:247,damage:6,push:15,stun:20,step:23},
 kick:   {startup:11,end:34,range:298,damage:12,push:84,stun:20,step:27},
 launch: {startup:8,end:38,range:307,damage:16,push:128,stun:33,step:55,lift:14},
};
// Additional recovery for regular attacks and offensive skills. Leave
// startup, hit windows, projectiles, utility moves and ultimates alone.
const ATTACK_RECOVERY=5;
for(const m of Object.values(techniques)){
 if(m.end>1&&m.damage>0&&!m.super)m.end+=ATTACK_RECOVERY;
}
function fighter(i){
 return {i,items:Array(GOODS.length).fill(0),maxHp:MAX_HP,x:i?1110:490,y:0,vy:0,vx:0,takeoff:0,drift:0,face:i?-1:1,walk:0,pace:0,hp:MAX_HP,trail:MAX_HP,power:0,uses:ULT_LIMIT,broken:0,cool:[0,0,0],dazed:0,silence:0,hitAge:0,capped:false,pendingUlt:false,
 command:'',commandTime:0,heldDirs:0,pendingSkill:0,cpuCommand:0,cpuWait:0,cpuSkill:0,
 payout:null,luckStun:0,shadow:0,barrier:0,shieldTime:0,thrown:null,move:'',route:'',pursuit:0,age:0,struck:false,block:false,stun:0,flash:0,combo:0,chain:0,confirmed:false,follow:null,contact:null,fromMove:null,reaction:null,bounce:0,freezeKey:null,plan:[],think:15+i*8,
 aiDir:0,aiGuard:false,call:'',show:0};
}
const GOODS=[
 {name:'Iron Fist',effect:'+1 damage per basic hit'},
 {name:'Arc Blade',effect:'+2 damage per skill hit'},
 {name:'Vitality Orb',effect:'+10 max HP each round'},
 {name:'Magic Cloak',effect:'Take 2 less damage per skill hit'},
 {name:'Speed Boots',effect:'+12% walk speed · +4 HP'},
 {name:'Purity Charm',effect:'−30% stun & silence · +4 HP'}
];
const categories=['Offense','Defense','Utility'];
// Per-item copy counts persist for this match. Each charm shortens
// the remaining duration, so repeated picks cannot invert a timer.
const statusLength=(p,t)=>Math.max(1,Math.round(t*.7**p.items[5]));
class Match{
 constructor(config,emit=()=>{},rng=Math.random,rules={}){
  this.practice=rules.practice===true;
  this.toWin=[1,2,3].includes(rules.toWin)?rules.toWin:2;
  this.seconds=[60,75,99].includes(rules.seconds)?rules.seconds:99;
  this.config=config;this.emit=emit;this.rng=rng;this.wins=[0,0];
  // One ledger per match. Projectile IDs keep late and multi-hit attacks tied to their cast.
  this.stats=[0,1].map(()=>({damage:0,attacks:0,landed:0,skills:0,blocks:0,best:0,recent:[]}));
  this.shopTime=rules.broadcast?1800:900;this.shop=null;this.stock=null;
  this.round=1;this.reset();
 }
 reset(){
  // Round transitions keep each side's stock and meter. Rematches create a new Match.
  const previous=this.players;
  this.players=[0,1].map(i=>({...fighter(i),style:this.config[i].style,
   uses:this.practice?Infinity:(previous?.[i].uses??ULT_LIMIT),
   power:this.practice?0:(previous?.[i].power??0)}));this.shots=[];this.timer=this.seconds*60;this.cam=800;this.zoom=.935;
  if(previous)for(const p of this.players){
   p.items=previous[p.i].items.slice();
   p.hp=p.trail=p.maxHp=MAX_HP+10*p.items[2]+4*(p.items[4]+p.items[5]);
  }
  this.stop=0;this.phase='intro';this.delay=95;this.winner=-1;this.finished=false;this.ticks=0;
  if(this.practice){
   this.players[0].x=705;this.players[1].x=895;this.players[0].power=100;
   this.phase='fight';this.ticks=20;this.rest=0;this.tip=this.players[0].style==='cermike'?'Start with a thrust':'Start with a jab';this.dirty=false;
  }
 }
 openShop(){
  // Offer the less collected item in each pair. Break ties using the
  // same rotating stock for both players, including after both are owned.
  if(!this.stock)this.stock=categories.map((_,j)=>2*j+Number(this.rng()>=.5));
  else this.stock=this.stock.map(id=>id^1);
  const offers=this.players.map(p=>this.stock.map(id=>p.items[id]>p.items[id^1]?id^1:id));
  this.phase='shop';this.stop=0;
  this.shop={offers,picks:[-1,-1],time:this.shopTime,reveal:0};
 }
 autoBuy(i){
  const held=this.shop.offers[i].map(id=>this.players[i].items[id]);
  const pool=[0,1,2].filter(j=>held[j]===Math.min(...held));
  return pool[Math.floor(this.rng()*pool.length)];
 }
 shopStep(inputs){
  const s=this.shop;
  if(s.reveal){
   if(!--s.reveal){this.shop=null;this.round++;this.reset()}
   return;
  }
  for(const i of [0,1]){
   if(s.picks[i]>=0)continue;
   const j=inputs[i]===null&&s.time<=this.shopTime-75?this.autoBuy(i):inputs[i]?.buy;
   if(Number.isInteger(j)&&j>=0&&j<3)s.picks[i]=j;
  }
  if(--s.time>0&&s.picks.includes(-1))return;
  for(const i of [0,1]){
   if(s.picks[i]<0)s.picks[i]=this.autoBuy(i);
   const j=s.picks[i];
   this.players[i].items[s.offers[i][j]]++;
  }
  s.reveal=120;
 }
 ai(p,o){
  const d=Math.abs(p.x-o.x),r=this.rng;
  const free=[1,2,3].filter(slot=>available(p,slot));
  if(!p.cpuCommand&&!p.pendingSkill&&!p.pendingUlt&&--p.think<=0){
   p.think=10+Math.floor(r()*14);p.aiGuard=false;p.aiDir=0;
   if(!p.plan.length&&!p.stun&&!p.move){
    if(charging(o)&&d<222&&r()<.46)p.plan=['light'];
    else if((o.move||this.shots.some(s=>s.owner!==p.i))&&r()<.38)p.aiGuard=true;
    else if(ultReady(p)&&(d<580||p.style==='axl'||p.style==='rappy'||p.style==='owa')&&(!o.move||o.stun||r()<.3))p.plan=['ult'];
    else if(this.config[p.i].style==='owa'&&available(p,2)&&p.hp<=p.maxHp-12&&d>355&&r()<.75){
     p.aiGuard=true;p.plan=['skill'];
    }
    else if(p.style==='cermike'&&available(p,2)&&p.hp<p.maxHp-8&&d>310&&r()<.6){
     p.aiGuard=true;p.plan=['skill'];
    }
    else if(d>225){
     p.aiDir=p.face;
     if(free.length&&(p.style!=='axl'||d<910)&&r()<.29){
      p.plan=['skill'];
      if(p.style==='axl'&&d>365)p.aiGuard=true;
      if(p.style==='rappy'&&d<560&&r()<.4)p.aiGuard=true;
      if(this.config[p.i].style==='tusk'&&d<680&&d>340&&r()<.5)p.aiGuard=true;
     }
     else if(d>375&&r()<.14)p.plan=['jump'];
    }else{
     const choice=r();
     if(choice<.22)p.aiGuard=true;
     else if(choice<.32)p.aiDir=-p.face;
     else if(choice<.43)p.plan=['light','light','light','light'];
     else if(choice<.57)p.plan=free.length&&r()<.32?['skill']:['light','light','heavy'];
     else if(choice<.62)p.plan=['alt','light','heavy','light'];
     else if(choice<.67)p.plan=['alt'];
     else if(choice<.71)p.plan=['heavy','alt','light','heavy'];
     else if(choice<.78)p.plan=['heavy'];
     else p.plan=[free.length?'skill':'light'];
    }
   }
  }
  // Use the same directional edges and attack checks for CPU and PvP.
  if(!p.stun&&canSpecial(p)&&p.hitAge===p.age&&!p.plan.length&&!p.cpuCommand&&!p.pendingSkill&&p.combo<=3&&free.length&&r()<.33)
   p.plan=['skill'];
  if((!p.move||canSpecial(p))&&!p.stun&&free.length&&p.plan[0]==='skill'){
   const ranged=p.style==='cermike'&&d>=360;
   const thirdRange={axl:413,owa:630,julz:280,rappy:315,marci:295,tusk:322,cermike:900};
   const third=ranged||d<thirdRange[p.style]&&(p.style==='marci'&&o.y>50||r()<.42);
   const second=p.aiGuard||p.style==='julz'&&d>315&&d<590&&r()<.5||p.style==='marci'&&d<225&&r()<.18;
   const wanted=second?2:third?3:1;
   p.plan=[];p.cpuCommand=1;p.cpuWait=0;p.cpuSkill=free.includes(wanted)?wanted:free[0];p.aiGuard=false;
  }
  if(p.cpuCommand){
   if(p.cpuWait>0){p.cpuWait--;return {}}
   const recipe=skillsByStyle[p.style][p.cpuSkill-1];
   const d=recipe.path[p.cpuCommand-1];
   if(!d){p.cpuCommand=0;return {press:[recipe.button]}}
   p.cpuCommand++;p.cpuWait=3;
   return {dir:d==='L'?-1:d==='R'?1:0,guard:d==='D',motion:d};
  }
  if(p.stun||p.plan[0]==='skill'||p.move&&p.age>=techniques[p.move].startup+4&&!p.confirmed)p.plan=[];
  let press=[];
  if(p.plan.length&&(!p.move||canLink(p)&&p.age>=cancelAt(p,p.plan[0])))press.push(p.plan.shift());
  return {dir:p.aiDir,guard:p.aiGuard,press};
 }
 begin(p,key,guard=false){
  const slot=key==='skill'?p.pendingSkill:0;
  if(key==='skill'){
   if(!slot||!available(p,slot)||!skillRelease(p))return;
   resetCommand(p);
   if(slot>1&&(p.y||p.takeoff))return;
  }
  const cancel=canSpecial(p),viaSkill=cancel&&p.skillCast;
  const previous=p.confirmed||slot&&cancel?p.route:'';
  const route=attackKey[key]?previous+attackKey[key]:'';
  let move=route?basicMove(p.style,route):null;
  if(slot){
   move=skillsByStyle[p.style][slot-1].move;
   if(move==='dispose'&&(p.y||Math.abs(this.players[1-p.i].x-p.x)>270))move='rebound';
   if(move==='lantern'&&p.ward)return;
  }
  if(key==='ult'&&!p.shadow)move=({marci:'unleash',owa:'thunder',tusk:'walrus',julz:'eclipse',cermike:'fivefold',axl:'monuments',rappy:'allIn'})[p.style];
  if(!move||key==='ult'&&!ultReady(p))return;
  if(slot)p.cool[slot-1]=COOLDOWN[slot-1];
  p.capped=p.pendingUlt=false;p.hitAge=0;
  const offensive=!['hotcake','protect','lantern'].includes(move);
  p.cast=offensive?++this.stats[p.i].attacks:0;
  p.skillCast=key==='skill';
  if(move==='protect'){p.barrier=12;p.shieldTime=150;}
  if(move==='rebound'){p.vy=0;p.drift=0;p.takeoff=0;p.launchY=p.y;}
  if(key==='ult'){resetCommand(p);p.power=0;if(!this.practice)p.uses--;p.broken=0;p.payout=null;}
  p.fromMove=previous||viaSkill?p.move:null;p.contact=null;
  p.move=move;p.route=route;
  const m=techniques[move],rival=this.players[1-p.i];
  // Transfer momentum into a small, capped step. No tracking after startup,
  // no teleport, and no chase boost after the defender regains control.
  p.pursuit=0;
  if((previous||viaSkill)&&rival.stun&&!p.y&&!p.takeoff){
   const gap=(rival.x-p.x)*p.face;
   if(gap>0&&gap<380){
    if(rival.vx*p.face>0)rival.vx*=.42;
    p.vx=0;
    if(route||slot&&m.range&&move!=='seismic')p.pursuit=clamp(gap-177,0,m.radial?42:viaSkill?114:78);
   }
  }
  // Linked heavies and kicks skip the first windup poses, never active frames.
  // Shorten the next windup on contact, but keep utility casts and the
  // interruptible ultimate windup intact. Movement never starts past impact.
  p.age=(previous||viaSkill)&&route?Math.max(0,m.startup-8):0;
  if(cancel&&slot&&m.damage&&move!=='seismic')
   p.age=Math.min(m.step>=200?7:5,Math.max(0,m.startup-7));
  p.struck=false;p.confirmed=false;p.follow=null;p.block=false;
  p.call=m.name||(p.style==='cermike'&&({finish:'Final Cut',rising:'Rising Blade'})[move])||altNames[move]||({baton:'Baton Bash',fault:'Fault Line',rockRoll:'Boulder Roll',monuments:'Monument Fall',cashSlap:'Money Slap',payday:'Payday Rush',coin:'Coin Toss',allIn:'All In',keyboard:'Keyboard Smash',crucifix:'Holy Cross',xRush:'Cross Rush',eclipse:'Eclipse',walrus:'Walrus Punch!',snowball:'Snowball',shards:'Ice Shards',axe:'Ice axe',finish:'Power uppercut',drive:'Power drive',hotcake:'Hotcake break',roar:'Roar',thunder:'Thunder roar',dispose:'Dispose',rebound:'Rebound',protect:'Bodyguard',unleash:'Unleash',rising:'Rising fist',launch:'Sky breaker'})[move]||'';
  if(move==='finish')p.call=strings[p.style][3];
  if(p.shadow&&move==='keyboard')p.call='Claw Smash';
  if(p.shadow&&move==='crossKick')p.call='Claw Sweep';
  if(p.call)p.show=move==='hotcake'?61:techniques[move].super?54:32;
  if(this.practice){
   this.dirty=true;this.tip=linkSource(p)?'Wait for the hit':move==='finish'?'Finisher':p.call||'Recover';
  }
  this.emit('move',p,move);
 }
 interrupt(p){
  resetCommand(p);p.pendingUlt=p.capped=false;
  const key=p.move;
  if(charging(p)||channeling(p)){
   p.broken=52;p.plan=[];p.follow=null;p.show=0;
   this.emit('break',p,key);
  }
  p.move='';p.route='';p.pursuit=0;p.age=0;p.follow=p.freezeKey=null;p.confirmed=false;p.contact=null;
 }
 resolveAllIn(p,o){
  const r=rollAllIn(this.rng),target=r.self?p:o;
  const prior=target.hp;
  // All In changes HP directly, independent of range, guard or shield.
  if(r.heal&&target.hp>0)target.hp=Math.min(target.maxHp,target.hp+r.heal);
  if(r.key==='jackpot')target.hp=0;
  if(r.damage)target.hp=Math.max(0,target.hp-r.damage);
  const change=target.hp-prior;
  if(!r.self&&(change<0||r.stun))this.recordHit(p,p.cast,false,-change);
  target.trail=Math.max(target.trail,target.hp);
  if(change<0)target.flash=8;
  if(!r.self&&(change<0||r.stun)&&techniques[target.move]?.super)this.interrupt(target);
  if(r.stun){
   resetCommand(target);target.pendingUlt=false;
   target.luckStun=statusLength(target,r.stun);target.stun=Math.max(target.stun,target.luckStun);
   target.walk=0;target.takeoff=0;target.block=false;target.follow=null;target.plan=[];
   if(!r.self){target.move='';target.route='';target.confirmed=false;target.age=0;target.show=0;}
  }
  const detail=r.key==='jackpot'?'K.O.':r.stun?+(target.luckStun/60).toFixed(2)+'s':(change>=0?'+':'')+change+' HP';
  p.payout={...r,detail,life:94};p.show=0;
  if(this.practice)this.tip=r.label+'  '+detail;
  if(r.key==='jackpot'||r.key==='big')this.stop=Math.max(this.stop,9);
  this.emit('payout',p,r.key);
 }
 act(p,o,input){
  readCommand(p,input);
  if(p.payout&&!--p.payout.life)p.payout=null;
  if(p.luckStun)p.luckStun--;
  for(let j=0;j<3;j++)if(p.cool[j])p.cool[j]--;
  for(const k of ['shadow','dazed','silence','stun','flash','chain','show','broken'])if(p[k]>0)p[k]--;
  if(!p.chain)p.combo=0;
  if(p.shieldTime&&!--p.shieldTime)p.barrier=0;
  if(p.thrown){
   // Follow an arc behind the thrower, releasing at the new ground point.
   const t=p.thrown,u=++t.age/24;
   p.x=lerp(t.from,t.to,u);p.y=t.y*(1-u)+4*u*(1-u)*187;
   if(t.age===24){p.thrown=null;p.face=this.players[1-p.i].x>p.x?1:-1;}
   return;
  }
  p.trail=Math.max(p.hp,p.trail-.52);
  p.walk=0;p.block=false;
  if(!p.stun&&!p.move)p.face=o.x>p.x?1:-1;
  if(!p.stun){p.reaction=null;p.bounce=0;}
  if(p.stun)p.follow=p.freezeKey=null;
  else{
   const frozen=p.freezeKey;p.freezeKey=null;
   const key=frozen?.key||input.press?.[0];
   if(p.pendingUlt){
    if(!canFinish(p))p.pendingUlt=false;
    else if(skillRelease(p))this.begin(p,'ult');
   }else if(p.pendingSkill){
    if(skillRelease(p))this.begin(p,'skill');
   }else if(!p.move){
    if(key){
     if(key==='jump'){if(!p.y&&!p.takeoff)p.takeoff=5;}
     else if(key!=='skill')this.begin(p,key,frozen?.guard??input.guard);
    }
    if(!p.move){
     p.block=!!input.guard&&!p.takeoff&&!p.y&&p.vy===0;
     p.walk=p.block||p.takeoff||p.y?0:(input.dir||0);
     p.x+=p.walk*7.4*(1+.12*p.items[4]);p.pace+=p.walk*.18;
    }
   }else{
    const pending=p.follow;
    bufferPress(p,input);
    if(p.follow&&p.confirmed&&p.age>=cancelAt(p,p.follow.key)){
     if(accepts(p,p.follow.key)){
      const queued=p.follow;
      this.begin(p,queued.key,queued.guard);
      if(queued.next&&accepts(p,queued.next.key))p.follow=queued.next;
      // A fresh switch on the exact handoff tick belongs to the new swing.
      // The same tap cannot fill two slots.
      if(!queued.next&&pending===queued&&input.press?.length===1&&input.press[0]!==queued.key)
       bufferPress(p,input);
     }
     else p.follow=null;
    }
   }
  }
  if(p.takeoff&&--p.takeoff===0){
   p.vy=20.6;p.drift=(input.dir||0)*9.6;
  }
  if((p.y||p.vy>0)&&p.move!=='rebound'){
   // Carry momentum through aerial strikes. Light steering remains available.
   if(!p.stun&&!p.move)p.drift=lerp(p.drift,(input.dir||0)*9.6,input.dir ? .16 : .065);
   p.x+=p.drift;
  }
  if(p.move){
   const m=techniques[p.move];p.age++;
   if(m.super&&p.age===m.startup)this.emit('release',p,p.move);
   if(p.age>0&&p.age<=m.startup&&!p.struck){
    const f=p.age/m.startup,df=1/m.startup;
    const step=m.step+p.pursuit+(p.move==='jab'?9:heavyMoves.has(p.move)?17:0)+(p.fromMove&&m.step&&m.step<150?14:0);
    const advance=step*(f*f-(f-df)**2);
    p.x+=p.face*Math.min(advance,Math.max(0,(o.x-p.x)*p.face-157));
   }
   if(p.move==='eclipse'&&p.age===m.startup){
    p.shadow=SHADOW_TIME;p.power=0;
   }
   if(p.move==='sanctuary'&&p.age===m.startup){p.barrier=8;p.shieldTime=120}
   if(p.move==='hotcake'&&p.age===m.startup){
    // Eating can be interrupted before the bite. Award the benefits once.
    const heal=Math.min(12,p.maxHp-p.hp),charge=p.uses?Math.min(10,100-p.power):0;
    p.hp+=heal;p.trail=Math.max(p.trail,p.hp);p.power+=charge;
    p.call=[heal&&('+'+heal+' HP'),charge&&('+'+Math.ceil(charge)+' ULT')].filter(Boolean).join('  ')||'Full!';
    p.show=40;this.emit('bite',p,p.move);
   }
   if(p.move==='lantern'&&p.age===m.startup){
    p.ward={hp:3,x:clamp(p.x+96*p.face,-570,2170),age:0,flash:0,last:''};
   }
   const elapsed=p.age-m.startup;
   if(p.move==='monuments'&&elapsed>=0&&elapsed<=32&&elapsed%16===0){
    // Each statue commits to a position independently. A hit cancels any not yet cast.
    this.shots.push({x:o.x,y:805,owner:p.i,cast:p.cast,skill:p.skillCast,dir:p.face,move:elapsed===32?'stoneFinal':'stoneDrop',travel:0,stone:true});
   }
   if(m.sonic&&(elapsed===0||(p.move==='thunder'&&(elapsed===12||elapsed===24)))){
    const key=elapsed===24?'echo':p.move;
    this.shots.push({x:p.x+94*p.face,y:p.y+306,owner:p.i,cast:p.cast,skill:p.skillCast,dir:p.face,move:key,travel:0});
    this.emit('voice',p,key);
   }
   if(m.shot&&!m.sonic&&p.age===m.startup){
    this.shots.push({x:p.x+125*p.face,y:p.y+(p.move==='coin'?316:232),owner:p.i,cast:p.cast,skill:p.skillCast,dir:p.face,move:p.move,travel:0});
    this.emit('fire',p,p.move);
   }
   if(!p.contact&&p.age>m.startup+4)p.follow=null;
   // Never auto-cast a queued follow-up on a blocked or missed skill.
   if(p.pendingSkill&&(p.contact==='guard'||p.skillCast&&!p.contact&&p.age>=actionEnd(p)))p.pendingSkill=0;
   if(p.age>=actionEnd(p)){
    p.move='';p.route='';p.pursuit=0;p.age=0;p.capped=p.pendingUlt=false;p.fromMove=p.contact=p.follow=null;p.confirmed=false;
   }
  }
  p.x=clamp(p.x+p.vx,-570,2170);p.vx*=.83;
  if(p.move==='rebound'){
   const u=Math.min(1,p.age/techniques.rebound.startup);
   p.y=(1-u)*p.launchY+4*u*(1-u)*168;p.vy=0;
   return;
  }
  if(p.bounce===1&&p.y>0&&p.y+p.vy<=0&&p.stun){
   p.y=0;p.vy=3.2;p.bounce=2;p.stun=Math.max(p.stun,13);
   this.emit('land',p,'finish');return;
  }
  p.y=Math.max(0,p.y+p.vy);p.vy=p.y?p.vy-1.12:0;if(!p.y)p.drift=0;
 }
 recordHit(p,cast,skill,damage){
  const s=this.stats[p.i];
  s.damage+=damage;
  if(!cast||s.recent.includes(cast))return;
  s.recent.push(cast);
  if(s.recent.length>12)s.recent.shift();
  s.landed++;if(skill)s.skills++;
 }
 hit(p,o,move,cast=p.cast,skill=p.skillCast){
  const m=techniques[move],b=o.block;
  const current=p.move===move&&cast===p.cast;
  const power=current&&p.route?routePower(move,p.route):m.damage;
  const base=p.shadow&&!m.super?Math.round(power*SHADOW_DAMAGE):power;
  // Gear never buffs ultimates, chip, healing or ward damage.
  const bonus=m.super?0:skill?2*(p.items[1]-o.items[3]):p.items[0];
  const damage=scaledDamage(Math.max(1,base+bonus),o.stun?p.combo:0);
  const raw=b?(move==='fivefold'||move==='lastCut'?1:move==='stoneDrop'?2:move==='stoneFinal'?3:move==='thunder'?2:move==='echo'?4:move==='unleash'?1:move==='pulseHit'?4:m.super?7:m.damage>=11?1:0):damage;
  const absorbed=Math.min(raw,o.barrier),dmg=Math.min(o.hp,raw-absorbed);
  o.barrier-=absorbed;
  if(!b&&p.hp>0&&this.config[p.i].style==='marci'&&dmg>0){
   p.hp=Math.min(p.maxHp,p.hp+Math.floor(dmg*0.1));
   p.trail=Math.max(p.hp,p.trail);
  }
  o.hp=Math.max(0,o.hp-dmg);
  if(b){this.stats[o.i].blocks++;this.stats[p.i].damage+=dmg}
  else this.recordHit(p,cast,skill,dmg);
  // Only damage that actually reaches HP charges meter.
  if(!b){
   if(move==='pickpocket'&&dmg&&p.uses){
    const steal=Math.min(12,o.power,100-p.power);
    o.power-=steal;p.power+=steal;
    if(steal){p.call='Stole '+steal+' meter';p.show=38}
   }
   if(!m.super)gainMeter(p,dmg*.55);
   gainMeter(o,dmg*.30);
  }
  const dir=Math.sign(o.x-p.x)||p.face;
  const capped=current&&!b&&!m.super&&o.stun>0&&p.combo>=LINK_LIMIT-1;
  const linking=current&&linkSource(p)&&!b&&!capped;
  // A committed follow-up keeps both fighters in reach. A standalone hit
  // and a finisher retain their full knockback.
  const push=linking&&p.follow?Math.min(32,m.push):m.push;
  o.vx=dir*push*(b?.068:.18);
  // Only this strike can unlock its follow-up, never a prior projectile.
  if(current){
   p.contact=b?'guard':'hit';p.hitAge=p.age;p.capped=capped;
   if(b||capped){
    p.pendingSkill=0;p.pendingUlt=false;p.follow=null;p.confirmed=false;
    p.command='';p.commandTime=0;
   }
   if(linkSource(p)){
    p.confirmed=!b;
    if(b)p.follow=null;
    if(this.practice)this.tip=b?'Blocked':'Hit confirmed';
   }
   if(!m.super&&!m.shot&&(move==='finish'||move==='rising'||heavyMoves.has(move)))p.vx=-dir*(b?5:2.3);
  }
  if(!b){
   if(!o.stun)p.combo=0;
   o.follow=null;o.confirmed=false;
   o.takeoff=0;o.drift=0;
   this.interrupt(o);
   if(move==='dispose'){
    const end=clamp(p.x-290*dir,-570,2170);
    o.thrown={from:o.x,to:end,y:o.y,age:0};o.vy=0;o.vx=0;
    o.move='';o.age=0;
   }
   // Normal hit reactions stay separate from timed stun and silence.
   const effect=dmg>0?statusMoves[move]:null;
   if(effect?.stun)o.dazed=Math.max(o.dazed,statusLength(o,effect.stun));
   if(effect?.silence)o.silence=Math.max(o.silence,statusLength(o,effect.silence));
   o.stun=Math.max(o.luckStun,o.dazed,move==='frostLock'&&effect?statusLength(o,m.stun):m.stun,linking?20:0);o.flash=8;o.combo=o.chain=0;o.show=0;

   const fall=move==='finish'||move==='rising'||move==='walrus'||move==='pulseHit'||move==='echo'||move==='stoneFinal';
   o.reaction=move==='frostLock'?'frozen':fall?'fall':m.lift?'air':move==='hook'||move==='cross'&&p.style==='owa'||move===alternate[p.style]?'body':heavyMoves.has(move)||move==='cross'?'side':'head';
   o.bounce=fall?1:0;
   // A second launcher can juggle a fighter, but cannot stack jump heights.
   if(m.lift)o.vy=Math.min(m.lift,Math.sqrt(2*1.12*Math.max(0,196-o.y)));
   p.comboDmg=(p.combo?p.comboDmg:0)+dmg;
   p.combo++;p.chain=Math.max(37,o.stun+1);this.stats[p.i].best=Math.max(this.stats[p.i].best,p.combo);
  }
  this.stop=Math.max(this.stop,impactStop(move,b));this.emit(b?'guard':'hit',o,move);
 }
 // Wards live on the floor, outside the fighter collision solver. One swing
 // can hit both targets but never strips two charges over its active frames.
 wardHit(owner){
  const w=owner.ward;
  w.flash=10;
  if(--w.hp===0)owner.ward=null;
 }
 updateWard(owner,rival){
  const w=owner.ward;
  if(!w)return;
  if(w.flash)w.flash--;
  w.age++;
  const m=techniques[rival.move];
  if(m?.range&&!m.shot&&rival.y<176){
   const t=rival.age-m.startup,gap=(w.x-rival.x)*rival.face;
   const multi=rival.move==='fivefold'?5:rival.move==='unleash'?6:0;
   const roll=rival.move==='rockRoll'||rival.move==='snowball';
   const active=multi?t>=0&&t<=4*multi&&t%multi===0:
    roll?rival.age>=(rival.move==='rockRoll'?9:12)&&t<=0:t>=0&&t<5;
   const id=rival.cast+':'+(multi?t:0);
   if(active&&w.last!==id&&gap>=-(m.radial||rival.move==='whirlwind'?m.range:40)&&gap<m.range+30){
    w.last=id;this.wardHit(owner);
   }
  }
  if(!owner.ward)return;
  if(w.age%60===0&&owner.hp>0&&Math.abs(owner.x-w.x)<=360){
   owner.hp=Math.min(owner.maxHp,owner.hp+2);owner.trail=Math.max(owner.trail,owner.hp);
  }
 }
 // Commit to the rival at release. Four short aerial passes lead into
 // one final cut and a crossover with room to land even at a wall.
 bladePass(p,o){
  const t=p.age-ULT_START;
  if(t<0||t>29)return;
  if(!t){p.swordDir=o.x>=p.x?1:-1;p.vx=p.vy=p.drift=p.takeoff=0;}
  const dir=p.swordDir;
  const height=Math.sin(Math.PI*t/30);
  p.y=Math.max(0,Math.min(220,o.y*.55+55+94*height))*Math.min(1,(30-t)/8);
  p.vy=0;
  if(t<=20){
   p.face=dir;
   p.x=clamp(o.x-dir*(163+36*Math.sin(t*Math.PI/5)),-570,2170);
   if(t%5===0)this.hit(p,o,t===20?'lastCut':'fivefold');
  }
  if(t>20||!o.hp){
   if(t===21||!o.hp){
    o.x=clamp(o.x,dir<0?-405:-570,dir>0?2005:2170);
    o.vx=0;
   }
   p.x=clamp(o.x+dir*165,-570,2170);
   p.face=-dir;
   if(t===29)p.y=0;
  }
 }
 advance(inputs=[{},{}]){
  if(this.phase==='shop'){this.shopStep(inputs);return}
  if(this.phase==='result'){
   if(!this.finished&&--this.delay<=0)this.openShop();
   return;
  }
  if(this.phase==='intro'){if(--this.delay<=0)this.phase='fight';return;}

  if(this.stop){
   this.players.forEach((p,i)=>{
    const input=inputs[i],key=input?.press?.[0];
    readCommand(p,input,true);
    if(p.move)bufferPress(p,input);
    else if(key&&!p.pendingSkill&&!p.stun&&!p.thrown&&!p.freezeKey&&key!=='skill')p.freezeKey={key,guard:!!input.guard};
   });
   this.stop--;return;
  }
  if(this.practice){
   if(this.rest>=110){this.round++;this.reset();return;}
   inputs=[inputs[0]||{},{}];
  }else this.timer--;
  this.ticks++;
  const [a,b]=this.players;
  this.players.forEach((p,i)=>this.act(p,this.players[1-i],inputs[i]||this.ai(p,this.players[1-i])));
  const d=Math.abs(a.x-b.x),sign=a.x<=b.x?1:-1;
  const heightGap=clamp((Math.abs(a.y-b.y)-12)/132,0,1);
  const spacing=a.thrown||b.thrown?0:155*(1-heightGap*heightGap*(3-2*heightGap));
  if(d>1190||d<spacing){
   const gap=d>1190?1190:spacing, mid=clamp((a.x+b.x)/2,-570+gap/2,2170-gap/2);
   a.x=mid-sign*gap/2;b.x=mid+sign*gap/2;
  }
  if(a.ward)this.updateWard(a,b);if(b.ward)this.updateWard(b,a);
  // Both players' release frames are locked before resolving a trade.
  // Breaking a channel stops future strikes, never a wave already in flight.
  const released=[];
  for(const p of this.players){
   const o=this.players[1-p.i],m=techniques[p.move],gap=(o.x-p.x)*p.face;
   if(!m?.super||p.age<m.startup)continue;
   const age=p.age-m.startup;
   if(p.move==='fivefold'){
    released.push([p,o,'fivefold']);continue;
   }
   if(p.move==='allIn'&&age===0)released.push([p,o,'allIn']);
   if(o.thrown||gap<0)continue;
   if(p.move==='unleash'){
    const finisher=age===24;
    if(age<=24&&age%6===0&&gap<(finisher?310:m.range)&&Math.abs(p.y-o.y)<190){
     p.struck=true;released.push([p,o,finisher?'pulseHit':'unleash']);
    }
   }else if(m.range&&!m.shot&&!p.struck&&age<5&&gap<m.range&&Math.abs(p.y-o.y)<240){
    p.struck=true;released.push([p,o,p.move]);
   }
  }
  for(const [p,o,key] of released){
   if(key==='fivefold'){if(p.move==='fivefold')this.bladePass(p,o);continue}
   if(key==='allIn')this.resolveAllIn(p,o);
   else this.hit(p,o,key);
  }
  for(const p of this.players){
   const o=this.players[1-p.i],m=techniques[p.move],gap=(o.x-p.x)*p.face;
   if(!m||m.super||o.thrown)continue;
   if((p.move==='snowball'||p.move==='rockRoll')&&!p.struck&&p.age>=(p.move==='rockRoll'?9:12)&&p.age<=m.startup&&gap>=0&&gap<m.range&&Math.abs(p.y-o.y)<165){
    p.age=m.startup;p.struck=true;this.hit(p,o,p.move);continue;
   }
   if(m.range>0&&!m.shot&&!p.struck&&p.age>=m.startup&&p.age<m.startup+5&&(m.radial||p.move==='whirlwind'?Math.abs(gap)<m.range:gap>=0&&gap<m.range)&&Math.abs(p.y-o.y)<(m.height||165)){
    p.struck=true;this.hit(p,o,p.move);
   }
  }
  this.shots=this.shots.filter(s=>{
   const m=techniques[s.move],o=this.players[1-s.owner];
   if(s.stone){
    const frame=++s.travel;
    s.y=805*(1-Math.min(1,frame/16)**2);
    if(frame===16&&o.ward&&Math.abs(s.x-o.ward.x)<=105)this.wardHit(o);
    if(frame===16&&!o.thrown&&Math.abs(s.x-o.x)<=105)this.hit(this.players[s.owner],o,s.move,s.cast,s.skill);
    return frame<26;
   }
   if(m.sonic){
    const speed=m.super?36:29;s.travel+=speed;s.x+=speed*s.dir;
    if(s.travel>m.reach)return false;
   }else{const speed=23;s.x+=s.dir*speed;s.travel+=speed;if(s.travel>m.reach)return false;}
   if(s.move==='coin'&&s.travel<=276)s.y-=7;
   if(o.ward&&!s.hitWard&&Math.abs(s.x-o.ward.x)<75){s.hitWard=true;this.wardHit(o)}
   if(!o.thrown&&Math.abs(s.x-o.x)<(m.super?145:96)&&Math.abs(s.y-o.y-220)<(m.super?235:171)){
    this.hit(this.players[s.owner],o,s.move,s.cast,s.skill);return false;
   }
   return s.x>-900&&s.x<2500;
  });

  this.cam=lerp(this.cam,(a.x+b.x)/2,.115);
  // Keep framing independent of jump height.
  const target=clamp(1080/(Math.abs(a.x-b.x)+345),.79,.935);
  this.zoom=lerp(this.zoom,target,target<this.zoom?.29:.095);
  if(this.practice){
   const busy=a.move||a.walk||a.y||a.takeoff||a.shadow||b.stun||b.y||this.shots.length||a.ward;
   if(busy)this.dirty=true;
   this.rest=busy||!this.dirty?0:this.rest+1;
   if(linkSource(a)&&a.age===linkEnd(a)+1&&['Wait for the hit','Hit confirmed'].includes(this.tip))
    this.tip=a.confirmed?'Window closed':'Missed';
   return;
  }
  if(a.hp<=0||b.hp<=0||this.timer<=0){
   this.phase='result';this.delay=155;this.winner=a.hp===b.hp?-1:a.hp>b.hp?0:1;
   if(this.winner>=0)this.finished=++this.wins[this.winner]===this.toWin;
   this.emit('end',this.winner);
  }
 }
}
// Wire format v2. Bits 9..14 store up to three ordered direction presses between ticks.
// The low three bits still carry held movement for prediction.
const INPUT_LIMIT=32768;
function motionBits(taps){
 let code=0;
 for(const d of taps)code=((code<<2)|' LRD'.indexOf(d))&63;
 return code<<9;
}
function motionFrom(v){
 let taps='';
 for(let code=v>>>9;code;code>>>=2)if(code&3)taps=' LRD'[code&3]+taps;
 return taps||undefined;
}
// Bit 64 is retired. Keep Ultimate and Kick at their original positions.
const netActions=['jump','light','heavy',null,'ult','alt'];
function unpackKeys(v){
 return {motion:motionFrom(v),dir:(v&2?1:0)-(v&1?1:0),guard:!!(v&4),press:netActions.filter((key,i)=>key&&(v&(8<<i)))};
}
function onlineMatch(config,rules,seed){
 const game=new Match(config,()=>{},()=>{game.seed=(Math.imul(1664525,game.seed)+1013904223)>>>0;return game.seed/4294967296},rules);
 game.seed=seed;
 return game;
}
function netFrame(game,a,b){
 // Only the server issues 64..66 during the shop, together at reveal.
 if(game.phase==='shop'){
  game.advance([a,b].map(v=>({buy:v-64})));return;
 }
 for(const s of game.shots)s.previousX=s.x;
 game.advance([unpackKeys(a),unpackKeys(b)]);
}
// One active private room per Durable Object. All authority is bound to sockets.
// A joining client cannot choose its seat number, host status, score or result.
const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const arenas=['studio','rooftop','court','finals','stage'];
const styles=['marci','owa','tusk','julz','rappy','axl','cermike'];
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const code6=()=>Array.from({length:6},()=>letters[random()%32]).join('');
const send=(ws,data)=>{try{ws.send(JSON.stringify(data))}catch{}};
const drop=(ws,message)=>{send(ws,{t:'error',message});try{ws.close(4000,message)}catch{}};
const choice=(n,max)=>Number.isInteger(n)&&n>=0&&n<max;
class Arena {
 constructor(){
  this.members=[];this.phase='lobby';this.revision=0;this.seq=0;
  this.settings={map:'random',seconds:99,toWin:2,prediction:0};
 }
 get players(){return [0,1].map(i=>this.members.find(p=>p.slot===i))}
 get host(){return this.members.find(p=>p.host)}
 get held(){return this.members.some(p=>(p.host||p.slot>=0)&&!p.ws)}
 all(data){for(const p of this.members)if(p.ws)send(p.ws,data)}
 info(){
  const {phase,settings,revision,seq}=this;
  return {t:'state',phase,settings,revision,seq,matchId:this.matchId,held:this.held,arena:this.arena,
   members:this.members.map(({id,name,host,slot,pick,ready,ws,direct,again,link})=>({id,name,host,slot,pick,ready,online:!!ws,direct,again:!!again,link})),
   remaining:phase==='prediction'?Math.max(0,this.deadline-Date.now()):0};
 }
 publish(){this.all(this.info())}
 snapshot(){
  const {emit,rng,config,...game}=this.game;
  return {t:'sync',seq:this.seq,n:this.frame,game};
 }
 resetInputs(){
  clearInterval(this.pacer);
  this.pacer=setInterval(()=>this.advanceClock(),100);
  this.seq++;this.queues=[[],[]];this.started=Date.now();this.base=this.frame;
  this.publish();this.all(this.snapshot());
  if(this.game.shop&&!this.game.shop.reveal)for(const p of this.players){
   const slot=this.cart[p.slot];
   if(slot>=0&&p.ws)send(p.ws,{t:'bought',seq:this.seq,round:this.game.round,slot});
  }
 }
 invalidate(){
  this.revision++;
  for(const p of this.members)p.ready=p.again=false;
 }
 lobby(){
  clearInterval(this.pacer);
  this.phase='lobby';this.arena=null;this.game=null;this.invalidate();this.seq++;this.publish();
 }
 end(reason){
  const list=this.members.splice(0);this.closed=true;clearInterval(this.timer);clearInterval(this.pacer);
  for(const p of list)if(p.ws)drop(p.ws,reason);
 }
 remove(p){
  if(!this.members.includes(p))return;
  if(p.host)return this.end('Host closed the room.');
  this.members.splice(this.members.indexOf(p),1);
  if(p.slot>=0)this.lobby();else this.publish();
 }
 detach(p,ws){
  if(p.ws!==ws||!this.members.includes(p))return;
  p.ws=null;p.link=null;p.again=false;p.lost=Date.now();
  if(!p.host&&p.slot<0)return this.remove(p);
  this.publish();
 }
 check(){
  const now=Date.now();
  if(now-this.created>4*3600000)return this.end('Room expired after four hours.');
  if((this.phase==='lobby'||this.phase==='result')&&now-this.active>900000)return this.end('Room expired after 15 minutes of inactivity.');
  for(const p of [...this.members]){
   if(!p.ws&&now-p.lost>25000)this.remove(p);
   else if(p.ws&&now-p.seen>18000){const ws=p.ws;this.detach(p,ws);try{ws.close(4001,'Timeout')}catch{}}
  }
  if(this.held||this.closed)return;
  if(this.phase==='prediction'&&now>=this.deadline)this.begin();
  if(this.phase==='fight'&&now-this.progress>30000)this.lobby();
 }
 attach(ws,code,creating){
  let p=null,done=false;
  const timer=setTimeout(()=>{if(!p){done=true;drop(ws,'Join timed out.')}},8000);
  const leave=()=>{done=true;clearTimeout(timer);if(p)this.detach(p,ws)};
  ws.addEventListener('close',leave);ws.addEventListener('error',leave);
  ws.addEventListener('message',e=>{
   if(done||this.closed&&p)return;
   if(typeof e.data!=='string'||e.data.length>12000)return drop(ws,'Invalid packet.');
   let m;try{m=JSON.parse(e.data)}catch{return}
   if(!m||typeof m!=='object')return;
   if(!p){
    clearTimeout(timer);
    const reject=msg=>{done=true;drop(ws,msg)};
    if(m.t!=='join'||m.v!==11)return reject('Refresh the game to join.');
    if(creating){
     if(this.code)return reject('Code busy. Create again.');
    }else if(this.closed||!this.host)return reject('Room not found or expired.');
    if(!creating&&m.ticket)p=this.members.find(x=>x.ticket===m.ticket&&!x.ws);
    if(!p){
     if(m.ticket&&m.role!=='watch')return reject('Seat expired. Join the room again.');
     const name=typeof m.name==='string'?m.name.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,18):'';
     if(!name||!['play','watch'].includes(m.role))return reject('Enter your display name and role.');
     const slot=m.role==='play'?this.players.findIndex(x=>!x):-1;
     if(m.role==='play'&&(slot<0||this.phase!=='lobby'))return reject('Both seats are taken. Join as a spectator.');
     if(slot<0&&this.members.filter(x=>x.slot<0).length>=3)return reject('All three spectator seats are full.');
     if(creating){
      this.code=code;this.created=this.active=Date.now();this.timer=setInterval(()=>this.check(),1000);
     }
     p={id:crypto.randomUUID(),ticket:crypto.randomUUID(),name,host:creating,slot,pick:slot,ready:false,direct:m.direct===true&&slot>=0};
     this.members.push(p);
     if(slot>=0)this.invalidate();
    }
    p.ws=ws;p.seen=p.window=Date.now();p.messages=0;
    send(ws,{t:'hello',code,id:p.id,ticket:p.ticket});
    if(this.phase==='fight'&&!this.held&&(p.slot>=0||p.host)){
     this.progress=Date.now();this.resetInputs();
    }else{
     this.publish();if(this.game)send(ws,this.snapshot());
    }
    return;
   }
   if(p.ws!==ws)return;
   p.seen=Date.now();
   if(p.seen-p.window>=1000){p.window=p.seen;p.messages=0}
   if(++p.messages>100)return drop(ws,'Too many messages.');
   this.handle(p,m);
  });
 }
 begin(){
  this.matchId=crypto.randomUUID();
  for(const p of this.members)p.again=false;
  this.phase='fight';this.frame=0;this.progress=Date.now();
  this.game=onlineMatch(this.players.map(p=>({style:styles[p.pick]})),this.settings,random());
  this.resetInputs();
 }
 handle(p,m){
  const fail=message=>send(p.ws,{t:'note',message});
  if(m.t==='ping')return send(p.ws,{t:'pong',time:m.time});
  if(m.t==='link'){
   if(p.slot<0||this.phase!=='lobby'||!choice(m.ms,15001)||!choice(m.jitter,15001))return;
   if(p.reported&&Date.now()-p.reported<400)return;
   p.reported=Date.now();p.link={ms:m.ms,jitter:m.jitter};
   this.all({t:'link',id:p.id,link:p.link});return;
  }
  if(m.t==='leave'){this.remove(p);return}
  if(['rules','start','reset','lock'].includes(m.t)&&!p.host)return fail('Only the host can do that.');
  if(['pick','ready','input','signal','again','buy'].includes(m.t)&&p.slot<0)return fail('Spectators cannot play.');
  if(m.t==='reset'&&this.phase!=='lobby'){this.lobby();return}
  if(this.held)return;
  if(m.t==='again'&&this.phase==='result'&&m.matchId===this.matchId){
   p.again=m.yes===true;
   if(!this.players.every(x=>x?.ws&&x.again))return this.publish();
   for(const x of this.players)x.again=false;
   if(!this.settings.prediction)return this.begin();
   this.game=null;this.phase='prediction';this.deadline=Date.now()+this.settings.prediction*1000;
   this.active=Date.now();this.publish();return;
  }
  if(m.t==='signal'&&m.seq===this.seq&&p.direct&&this.phase==='fight'){
   const peer=this.players[1-p.slot];
   if(peer?.direct&&peer.ws&&typeof m.sdp==='string'&&m.sdp.length<10000)
    send(peer.ws,{t:'signal',seq:this.seq,sdp:m.sdp});
   return;
  }
  if(this.phase==='prediction'&&m.t==='lock')return this.begin();
  if(m.t==='buy'){
   if(this.phase!=='fight'||m.seq!==this.seq||m.round!==this.game.round||
      !this.game.shop||this.game.shop.reveal||!choice(m.slot,3))return;
   if(this.cart[p.slot]<0)this.cart[p.slot]=m.slot;
   send(p.ws,{t:'bought',seq:this.seq,round:m.round,slot:this.cart[p.slot]});
   return;
  }
  if(this.phase==='fight'&&m.t==='input')return this.ingest(p,m);
  if(this.phase!=='lobby')return;
  if(m.t==='rules'){
   if(![1,2,3].includes(m.toWin)||![60,75,99].includes(m.seconds)||![0,10,15,20,30,45,60,90].includes(m.prediction)||![...arenas,'random'].includes(m.map))return;
   this.settings={map:m.map,toWin:m.toWin,seconds:m.seconds,prediction:m.prediction};
   this.invalidate();
  }else if(m.t==='pick'&&choice(m.pick,styles.length)){
   if(p.pick===m.pick)return;
   p.pick=m.pick;this.invalidate();
  }else if(m.t==='ready'){
   if(m.revision!==this.revision)return fail('Picks or rules changed. Confirm again.');
   p.ready=m.ready===true;
  }else if(m.t==='start'){
   if(m.revision!==this.revision||!this.players.every(x=>x?.ready&&x.ws))return fail('Both players must be ready.');
   this.arena=this.settings.map==='random'?arenas[random()%arenas.length]:this.settings.map;
   if(!this.settings.prediction)return this.begin();
   this.phase='prediction';this.deadline=Date.now()+this.settings.prediction*1000;
  }else return;
  this.active=Date.now();this.publish();
 }
 ingest(p,m){
  if(m.seq!==this.seq||!Array.isArray(m.keys)||m.keys.length<1||m.keys.length>4||!m.keys.every(x=>choice(x,INPUT_LIMIT)))return;
  if(!Number.isSafeInteger(m.n)||m.n<0)return;
  const q=this.queues[p.slot],end=m.n+m.keys.length;
  const next=this.frame+q.length;
  if(end<=next||end>this.frame+24)return;
  // Ignore expired input frames. A returning tab may skip already settled frames.
  if(m.n>next)q.push(...Array(m.n-next).fill(0));
  q.push(...m.keys.slice(Math.max(0,next-m.n)));
  this.advanceClock();
 }
 advanceClock(){
  if(this.phase!=='fight'||this.held||this.closed)return;
  const [a,b]=this.queues,keys=[],n=this.frame;
  const due=this.base+Math.floor((Date.now()-this.started)*.06);
  // Wait up to 10 ticks for a late packet. A connected player whose browser
  // stops painting then contributes neutral input. A lost connection pauses.
  while(this.frame<due&&this.frame<n+24&&!this.game.finished){
   if((!a.length||!b.length)&&this.frame>=due-10)break;
   let x=a.shift()??0,y=b.shift()??0;
   const s=this.game.shop;
   if(s){
    // Never disclose a pending purchase in checkpoints or peer inputs.
    x=y=0;
    if(!s.reveal&&(s.time<=1||!this.cart.includes(-1))){
     if(this.cart[0]>=0)x=64+this.cart[0];
     if(this.cart[1]>=0)y=64+this.cart[1];
    }
   }
   netFrame(this.game,x,y);
   if(!s&&this.game.shop)this.cart=[-1,-1];
   this.frame++;keys.push(x,y);
  }
  if(!keys.length)return;
  this.active=this.progress=Date.now();
  this.all({t:'frames',seq:this.seq,n,keys});
  if(this.game.finished){
   clearInterval(this.pacer);this.phase='result';this.publish();this.all(this.snapshot());
  }else if(n%300+keys.length/2>=300)this.all({...this.snapshot(),t:'checkpoint'});
 }
}
export class Room extends Arena {
 async fetch(req){
  const pair=new WebSocketPair(),server=pair[1];server.accept();
  const [,op,code]=new URL(req.url).pathname.split('/');
  this.attach(server,code,op==='create');
  return new Response(null,{status:101,webSocket:pair[0]});
 }
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path==='/health')return Response.json({service:'wxc-knockout',version:1});
  if(req.method!=='GET'||req.headers.get('Origin')!=='https://mawruemdota.github.io'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Game connections only',{status:403});
  const [,v,room,extra]=path.split('/');
  if(v!=='v1'||extra!==undefined||!(room==='new'||/^[A-HJ-NP-Z2-9]{6}$/.test(room)))return new Response('Bad room',{status:400});
  const code=room==='new'?code6():room;
  const stub=env.ROOMS.get(env.ROOMS.idFromName(code));
  return stub.fetch(new Request('https://room/'+(room==='new'?'create':'join')+'/'+code,req));
 }
};
