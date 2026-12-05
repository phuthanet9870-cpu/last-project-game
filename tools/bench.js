const {chromium}=require('playwright');
// usage: node tools/bench.js out.json  — measures each skill's DPS contribution (pack of 10 / single dummy)
const fs=require('fs');
(async()=>{
const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1280,height:760}});
const errs=[];pg.on('pageerror',e=>errs.push('PE '+e.message));
await pg.goto('file://'+__dirname+'/../index.html');
const out=await pg.evaluate(()=>{
  const res={};
  function setup(cls,scn){
    localStorage.clear(); pickClass(cls); closePanel();
    P.level=30; P.skills={}; P.pass={}; P.slots=Array(10).fill(null);
    P.eq={weapon:{id:'w',slot:'weapon',rar:0,ilvl:20,name:'x',base:70,aff:[],leg:null,icon:'x'}};
    recalc(); mode='play';
    startFloor(1); G.enemies=[]; G.obs=[]; G.timers=[]; G.hitstop=0; G.w=2800;G.h=2000;
    P.x=1000;P.y=1000;
    const dm=[];
    const melee=['warrior','paladin','assassin'].includes(cls);const D=melee?(scn==='pack'?105:78):(scn==='pack'?230:140);
    const mk=(x,y)=>{const e=mkEnemy('husk',x,y,{aggro:true});e.hp=e.max=1e15;e.home={x,y};e.r=16;G.enemies.push(e);dm.push(e);};
    if(scn==='pack'){ for(let i=0;i<10;i++){const a=i/10*TAU;mk(1000+D+Math.cos(a)*(melee?42:75)*(i%2?1:.5),1000+Math.sin(a)*(melee?42:75)*(i%2?1:.5));} }
    else mk(1000+D,1000);
    return dm;
  }
  function run(cls,id,scn,secs,withBasic){
    const dm=setup(cls,scn);
    if(id){P.skills[id]=3;}
    recalc(); P.hp=P.maxHp;
    const melee2=['warrior','paladin','assassin'].includes(cls);const cx=1000+(melee2?(scn==='pack'?105:78):(scn==='pack'?230:140)), cy=1000;
    const dt=1/60, n=Math.round(secs/dt);
    let mana0=0;
    for(let i=0;i<n;i++){
      mouse.x=cx-cam.x+W/2; mouse.y=cy-cam.y+H/2;
      P.divine=1e9; P.hp=P.maxHp; P.mana=P.maxMana; P.noMana=0;
      for(const e of dm){ if(e.hp>0){e.st.stun={t:1e9}; e.x=e.home.x; e.y=e.home.y; e.kx=e.ky=0;} }
      if(withBasic) playerBasic();
      if(id) castSkill(id);
      update(dt); if(!P.dash){P.x=1000;P.y=1000;P.vx=P.vy=0;}
      G.hitstop=0; G.enemies.forEach(e=>{e.dead=false});
      if(G.enemies.length!==dm.length) G.enemies=dm.slice();
    }
    let tot=0; for(const e of dm) tot+=1e15-e.hp;
    return tot/secs;
  }
  for(const cls of Object.keys(CLASSES)){
    const c=CLASSES[cls]; res[cls]={};
    const base={pack:run(cls,null,'pack',20,true),single:run(cls,null,'single',20,true)};
    res[cls]._base=base;
    for(const sk of c.skills){
      const win=Math.max(20,Math.ceil(sk.cd*2));
      const q3=sk.p(3);const r={lvl:sk.lvl,cd:sk.cd,mana:sk.mana,kind:sk.kind,hasCoef:!!(q3.coef>0||q3.aoeCoef>0||(q3.pulse&&q3.pulse.coef>0)||(q3.land&&q3.land.coef>0)),corpse:!!q3.corpse,bal:(typeof BAL!=='undefined'&&BAL[sk.id])||1};
      r.pack=(run(cls,sk.id,'pack',win,true)-base.pack);
      r.single=(run(cls,sk.id,'single',win,true)-base.single);
      res[cls][sk.id]=r;
    }
  }
  return res;
});
fs.writeFileSync(process.argv[2]||'bench.json',JSON.stringify(out,null,1));
console.log('errs',errs.slice(0,5));
await b.close();})();
