'use strict';
/* ============ helpers ============ */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n) + '';
const R = (b, r, k = .14) => b * (1 + k * (r - 1)); // per-rank scaling
function mixCol(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/* ============ elements ============ */
const ELEM = {
  phys:{n:'กายภาพ',c:'#d0d0d0'}, fire:{n:'ไฟ',c:'#ff7a3d'}, cold:{n:'น้ำแข็ง',c:'#6fd0ff'},
  lightning:{n:'สายฟ้า',c:'#ffe66b'}, poison:{n:'พิษ',c:'#8be04a'}, holy:{n:'แสงศักดิ์สิทธิ์',c:'#ffe9a0'},
  shadow:{n:'เงามืด',c:'#b070ff'}
};

/* ============ classes & skills ============ */
// kind: arc | proj | nova | zone | dash | buff | spin | chain | summon | blink | step | strikes | mark
const CLASSES = {
  warrior: {
    n:'Vanguard', th:'นักรบแนวหน้า', icon:'⚔️', col:'#e0553d', life:140, lifeLv:17, mana:70, manaLv:2, speed:218,
    style:'ประชิด · ทนทาน · ดูดเลือด',
    desc:'ตัวหน้าที่ทนที่สุด ฟาดแรง ดูดเลือดเพื่ออยู่รอด เหมาะกับสายบิลด์ Whirlwind หรือ Slam สตัน',
    weapons:['Blade','Cleaver','Greatsword','Warblade'], wicon:'⚔️',
    basic:{n:'Slash',icon:'🗡️',cd:.55,kind:'arc',p:()=>({range:88,arc:2.2,coef:1.0,el:'phys',knock:40})},
    unique:{id:'u_war',n:'Bloodlust',icon:'🩸',d:'+1.5% ดูดเลือด และ +2 HP ต่อการโจมตี / แต้ม',f:(s,r)=>{s.ls+=1.5*r;s.loh+=2*r;}},
    skills:[
      {id:'w_whirl',n:'Whirlwind',icon:'🌀',lvl:1,cd:6,mana:22,kind:'spin',d:'หมุนฟาดศัตรูรอบตัวต่อเนื่อง เคลื่อนที่ได้ระหว่างหมุน ทำให้เลือดไหล',
        p:r=>({dur:1.4+(r>=3?.4:0)+(r>=5?.5:0),tick:.2,radius:100+(r>=4?28:0),coef:R(.8,r),el:'phys',st:{bleed:[3,.25]},col:'#ffb09a'})},
      {id:'w_slam',n:'Ground Slam',icon:'🔨',lvl:3,cd:8,mana:26,kind:'nova',d:'ทุบพื้นสร้างคลื่นกระแทก ศัตรูสตัน',
        p:r=>({radius:150+(r>=3?30:0)+(r>=5?40:0),coef:R(2.5,r),el:'phys',st:{stun:[1.1+(r>=4?.5:0)]},shake:12,col:'#e0a070'})},
      {id:'w_charge',n:'Shield Rush',icon:'🛡️',lvl:5,cd:7,mana:15,kind:'dash',d:'พุ่งชนทะลุศัตรู สตัน และอมตะชั่วครู่ (Rank 5 คูลดาวน์รีเซ็ตเมื่อฆ่าได้)',
        p:r=>({dist:340,coef:R(1.7,r),radius:48,el:'phys',st:{stun:[.7]},inv:.4,resetOnKill:r>=5,col:'#ffd0a0'})},
      {id:'w_cry',n:'War Cry',icon:'📣',lvl:8,cd:18,mana:20,kind:'buff',d:'เพิ่มดาเมจ ลดความเสียหายที่ได้รับ และเร่งการโจมตี',
        p:r=>({dur:9,n:'War Cry',col:'#ffcf5a',mods:{dmgPct:20+8*r,dr:10+3*r,aspd:10+3*r}})},
      {id:'w_spear',n:'Spear Throw',icon:'🔱',lvl:12,cd:3,mana:12,kind:'proj',d:'ขว้างหอกทะลุศัตรู ทำให้เลือดไหล',
        p:r=>({n:r>=5?3:1,spread:.3,speed:950,coef:R(2.3,r),r:10,pierce:7,life:.85,el:'phys',st:{bleed:[4,.35]},col:'#e8e8e8',shape:'spear'})},
      {id:'w_rend',n:'Rend',icon:'🩸',lvl:16,cd:5,mana:18,kind:'arc',d:'ฟันกว้างสร้างบาดแผลเลือดไหลหนัก',
        p:r=>({range:125,arc:2.7,coef:R(1.8,r),el:'phys',st:{bleed:[5,.65]},knock:0})},
      {id:'w_berserk',n:'Berserk',icon:'😡',lvl:20,cd:30,mana:30,kind:'buff',d:'คลั่ง! โจมตีเร็ว ดูดเลือดสูง ดาเมจสูง แต่รับดาเมจมากขึ้น',
        p:r=>({dur:10,n:'Berserk',col:'#ff4040',mods:{aspd:35+5*r,ls:8+2*r,dmgPct:20+5*r,dr:-20}})},
    ]
  },
  ranger: {
    n:'Ranger', th:'นักธนู', icon:'🏹', col:'#4cc36e', life:95, lifeLv:11, mana:90, manaLv:3, speed:232,
    style:'ระยะไกล · ลูกธนูหลายทิศ · พิษ',
    desc:'ยิงจากระยะไกล เปลี่ยนไอเทมให้ยิงหลายลูก/ทะลุได้ ธนูพิษและกับดักควบคุมฝูง',
    weapons:['Shortbow','Longbow','Recurve','Hunter Bow'], wicon:'🏹',
    basic:{n:'Quick Shot',icon:'🏹',cd:.45,kind:'proj',p:()=>({n:1,spread:0,speed:800,coef:.95,r:6,pierce:0,life:.75,el:'phys',col:'#d8f0c0'})},
    unique:{id:'u_rng',n:'Eagle Eye',icon:'🦅',d:'+1.5% Crit และ ลูกธนูทะลุเพิ่ม 1 ตัวทุก 2 แต้ม',f:(s,r)=>{s.crit+=1.5*r;s.pierce+=Math.floor(r/2);}},
    skills:[
      {id:'r_multi',n:'Multishot',icon:'🎯',lvl:1,cd:2.5,mana:14,kind:'proj',d:'ยิงลูกธนูเป็นรูปพัด',
        p:r=>({n:4+(r>=3?1:0)+(r>=5?2:0),spread:.75,speed:780,coef:R(.95,r),r:6,pierce:0,life:.7,el:'phys',col:'#e8ffd0'})},
      {id:'r_poison',n:'Poison Arrow',icon:'☠️',lvl:3,cd:4,mana:16,kind:'proj',d:'ลูกธนูพิษ สะสมพิษซ้อนได้ (Rank 3+ ระเบิดกลุ่มพิษ)',
        p:r=>({n:1,spread:0,speed:850,coef:R(1.3,r),r:7,pierce:0,life:.8,el:'poison',st:{poison:[5,.55]},aoe:r>=3?85:0,aoeCoef:R(.8,r),col:'#9be85a'})},
      {id:'r_rain',n:'Rain of Arrows',icon:'🌧️',lvl:5,cd:9,mana:28,kind:'zone',d:'ห่าธนูตกลงพื้นที่เป้าหมายต่อเนื่อง',
        p:r=>({at:'cursor',range:540,radius:130+(r>=4?35:0),coef:R(.55,r),delay:.2,dur:3,tick:.3,el:'phys',col:'#bfffd0'})},
      {id:'r_explo',n:'Explosive Shot',icon:'💥',lvl:8,cd:6,mana:20,kind:'proj',d:'ลูกธนูระเบิดไฟ ดาเมจพื้นที่',
        p:r=>({n:1,spread:0,speed:760,coef:R(1.2,r),r:8,pierce:0,life:.9,el:'fire',st:{burn:[3,.4]},aoe:100,aoeCoef:R(2.6,r),col:'#ff9a50'})},
      {id:'r_ballista',n:'Ballista Bolt',icon:'➡️',lvl:12,cd:5,mana:22,kind:'proj',d:'ยิงหอกใหญ่ทะลุทุกอย่างในเส้นตรง',
        p:r=>({n:r>=5?2:1,spread:.12,speed:1250,coef:R(3.1,r),r:12,pierce:99,life:.9,el:'phys',col:'#ffffff',shape:'spear'})},
      {id:'r_trap',n:'Frost Trap',icon:'❄️',lvl:16,cd:10,mana:24,kind:'zone',d:'วางกับดักน้ำแข็ง แช่แข็งเป้าหมาย',
        p:r=>({at:'cursor',range:500,radius:125,coef:R(2.2,r),delay:.55,dur:0,tick:0,el:'cold',st:{chill:[3],stun:[1.3+(r>=4?.7:0)]},col:'#8fe0ff'})},
      {id:'r_barrage',n:'Arrow Barrage',icon:'🎆',lvl:20,cd:20,mana:40,kind:'proj',d:'ยิงธนูรอบตัว 360° สองระลอก',
        p:r=>({n:16+(r>=3?4:0)+(r>=5?4:0),spread:TAU,waves:2,speed:640,coef:R(1.0,r),r:7,pierce:1,life:.9,el:'phys',col:'#fff0b0'})},
    ]
  },
  mage: {
    n:'Arcanist', th:'จอมเวทธาตุ', icon:'🔮', col:'#4aa3ff', life:85, lifeLv:9, mana:130, manaLv:5, speed:222,
    style:'ระเบิดธาตุ · AoE · ควบคุม',
    desc:'พลังทำลายล้างสูงสุด เปราะบางที่สุด ผสมไฟ/น้ำแข็ง/สายฟ้า ใช้ Blink หนีและควบคุมสนาม',
    weapons:['Staff','Wand','Scepter','Orb Staff'], wicon:'🔮',
    basic:{n:'Spark',icon:'⚡',cd:.5,kind:'proj',p:()=>({n:1,spread:0,speed:640,coef:.9,r:7,pierce:0,life:.8,el:'lightning',col:'#fff2a0'})},
    unique:{id:'u_mag',n:'Arcane Surge',icon:'✨',d:'+7% ดาเมจธาตุ (ไฟ/น้ำแข็ง/สายฟ้า) และ +1 ฟื้นมานา/วิ / แต้ม',f:(s,r)=>{['fire','cold','lightning'].forEach(e=>s.elem[e]=(s.elem[e]||0)+7*r);s.manaRegen+=r;}},
    skills:[
      {id:'m_fire',n:'Fireball',icon:'🔥',lvl:1,cd:1.1,mana:12,kind:'proj',d:'ลูกไฟระเบิดเป็นวง ติดไฟ',
        p:r=>({n:r>=5?2:1,spread:.2,speed:560,coef:R(1.0,r),r:10,pierce:0,life:1.1,el:'fire',st:{burn:[3,.45]},aoe:80+(r>=3?25:0),aoeCoef:R(1.8,r),col:'#ff8a3a'})},
      {id:'m_nova',n:'Frost Nova',icon:'🧊',lvl:3,cd:7,mana:22,kind:'nova',d:'คลื่นน้ำแข็งรอบตัว ชะลอ/แช่แข็งศัตรู',
        p:r=>({radius:170+(r>=4?35:0),coef:R(1.5,r),el:'cold',st:{chill:[3],stun:[r>=3?1.0:0]},col:'#9fe4ff'})},
      {id:'m_chain',n:'Chain Lightning',icon:'⛓️',lvl:5,cd:2,mana:16,kind:'chain',d:'สายฟ้ากระโดดไปมาระหว่างศัตรู',
        p:r=>({jumps:3+(r>=3?2:0)+(r>=5?3:0),range:230,start:480,coef:R(1.35,r),el:'lightning',st:{stun:[.25]},col:'#ffee66'})},
      {id:'m_blink',n:'Blink',icon:'🌠',lvl:8,cd:6,mana:10,kind:'blink',d:'เทเลพอร์ตไปยังเคอร์เซอร์ พร้อมระเบิดพลังตอนออก',
        p:r=>({dist:400,coef:R(1.4,r),radius:105,el:'lightning',col:'#c6a8ff'})},
      {id:'m_meteor',n:'Meteor',icon:'☄️',lvl:12,cd:10,mana:38,kind:'zone',d:'อุกกาบาตตกลงมาทำลายล้างพื้นที่',
        p:r=>({at:'cursor',range:560,radius:150+(r>=4?30:0),coef:R(6.5,r),delay:.9,dur:0,tick:0,el:'fire',st:{burn:[4,.5]},col:'#ff6a2a',shake:14,meteor:true})},
      {id:'m_spike',n:'Glacial Spike',icon:'🗡️',lvl:16,cd:3,mana:20,kind:'proj',d:'ปลายน้ำแข็งทะลุศัตรู ชะลอ',
        p:r=>({n:r>=5?3:1,spread:.22,speed:900,coef:R(2.9,r),r:11,pierce:3,life:.9,el:'cold',st:{chill:[3]},col:'#c8f2ff',shape:'spear'})},
      {id:'m_orb',n:'Storm Orb',icon:'🔵',lvl:20,cd:12,mana:35,kind:'proj',d:'ลูกพลังช้าๆ ปล่อยสายฟ้ากระแทกรอบตัวเป็นจังหวะ',
        p:r=>({n:1,spread:0,speed:150,coef:0,r:16,pierce:99,life:3.2+(r>=4?1:0),el:'lightning',pulse:{every:.28,coef:R(1.0,r),radius:120},col:'#8fb6ff',shape:'orb'})},
    ]
  },
  necro: {
    n:'Necromancer', th:'จอมอสูรกาย', icon:'💀', col:'#a56bd9', life:100, lifeLv:11, mana:120, manaLv:4, speed:212,
    style:'เรียกมินเนียน · สาปแช่ง · ศพระเบิด',
    desc:'เรียกกองทัพโครงกระดูกและโกเลมให้สู้แทน ระเบิดศพ สาปศัตรู เหมาะบิลด์สายมินเนียน',
    weapons:['Bone Wand','Skull Staff','Grave Scepter','Lich Rod'], wicon:'🦴',
    basic:{n:'Bone Shard',icon:'🦴',cd:.5,kind:'proj',p:()=>({n:1,spread:0,speed:700,coef:.9,r:6,pierce:0,life:.8,el:'shadow',col:'#e9e0f7'})},
    unique:{id:'u_nec',n:'Master of Death',icon:'☠️',d:'มินเนียน +12% ดาเมจ +10% HP / แต้ม และจำนวนสูงสุด +1 ทุก 2 แต้ม',f:(s,r)=>{s.minDmg+=12*r;s.minHp+=10*r;s.minCap+=Math.floor(r/2);}},
    skills:[
      {id:'n_skel',n:'Raise Skeletons',icon:'💀',lvl:1,cd:8,mana:25,kind:'summon',d:'เรียกโครงกระดูกนักรบมาต่อสู้',
        p:r=>({type:'skel',n:2+(r>=3?1:0)+(r>=5?2:0),dur:30,coef:R(1.0,r),cap:5})},
      {id:'n_spear',n:'Bone Spear',icon:'🦴',lvl:3,cd:3,mana:15,kind:'proj',d:'หอกกระดูกทะลุศัตรูทุกตัว',
        p:r=>({n:r>=5?3:1,spread:.2,speed:1050,coef:R(2.4,r),r:11,pierce:99,life:.85,el:'shadow',col:'#efe6ff',shape:'spear'})},
      {id:'n_corpse',n:'Corpse Explosion',icon:'💣',lvl:5,cd:5,mana:20,kind:'zone',d:'ระเบิดศพรอบเป้าหมาย ยิ่งมีศพมาก ดาเมจยิ่งแรง',
        p:r=>({at:'cursor',range:520,radius:135+(r>=4?30:0),coef:R(1.8,r),delay:.15,dur:0,tick:0,el:'shadow',corpse:R(.45,r),col:'#c58bff',shake:6})},
      {id:'n_curse',n:'Curse of Frailty',icon:'🕸️',lvl:8,cd:10,mana:22,kind:'zone',d:'สาปพื้นที่ ศัตรูรับดาเมจเพิ่มและเคลื่อนที่ช้า',
        p:r=>({at:'cursor',range:520,radius:170,coef:0,delay:.1,dur:6,tick:.5,el:'shadow',st:{vuln:[1.2,1.22+.04*r],chill:[1]},col:'#7a3aaa',curse:true})},
      {id:'n_armor',n:'Bone Armor',icon:'🛡️',lvl:12,cd:15,mana:24,kind:'buff',d:'เกราะกระดูกดูดซับดาเมจและลดความเสียหาย',
        p:r=>({dur:10,n:'Bone Armor',col:'#e9e0f7',shield:.3+.06*r,mods:{dr:15+3*r}})},
      {id:'n_siphon',n:'Soul Siphon',icon:'👁️',lvl:16,cd:4,mana:18,kind:'nova',d:'ดูดวิญญาณศัตรูรอบตัว ฟื้นเลือดต่อเป้าหมาย',
        p:r=>({radius:220,coef:R(1.7,r),el:'shadow',heal:.025+.003*r,col:'#d3a6ff'})},
      {id:'n_golem',n:'Bone Golem',icon:'🗿',lvl:20,cd:40,mana:50,kind:'summon',d:'เรียกโกเลมกระดูกยักษ์ ทนทานและตีแรง',
        p:r=>({type:'golem',n:1,dur:40,coef:R(2.4,r),cap:1})},
    ]
  },
  paladin: {
    n:'Templar', th:'อัศวินศักดิ์สิทธิ์', icon:'🔆', col:'#f2cf4b', life:125, lifeLv:15, mana:100, manaLv:3, speed:214,
    style:'แสงศักดิ์สิทธิ์ · ฮีล · ป้องกัน',
    desc:'ผสมโจมตีและพยุงตัวเอง ใช้พลังแสงฟื้นเลือดขณะสู้ มี Divine Shield อมตะช่วยเอาตัวรอดจากบอส',
    weapons:['Mace','Warhammer','Flail','Sun Maul'], wicon:'🔨',
    basic:{n:'Mace Strike',icon:'🔨',cd:.6,kind:'arc',p:()=>({range:80,arc:2.0,coef:1.1,el:'holy',knock:30})},
    unique:{id:'u_pal',n:'Aegis of Dawn',icon:'🛡️',d:'+2% ลดดาเมจ และ +6% ดาเมจแสง / แต้ม',f:(s,r)=>{s.dr+=2*r;s.elem.holy=(s.elem.holy||0)+6*r;}},
    skills:[
      {id:'p_smite',n:'Smite',icon:'⚡',lvl:1,cd:2,mana:14,kind:'zone',d:'เรียกสายฟ้าศักดิ์สิทธิ์ลงที่เคอร์เซอร์',
        p:r=>({at:'cursor',range:560,radius:95+(r>=4?20:0),coef:R(2.4,r),delay:.28,dur:0,tick:0,el:'holy',st:{stun:[.5]},col:'#fff3b0',beam:true})},
      {id:'p_rush',n:'Shield Charge',icon:'🛡️',lvl:3,cd:7,mana:16,kind:'dash',d:'พุ่งด้วยโล่ ชนศัตรูและได้เกราะเสริมชั่วคราว',
        p:r=>({dist:300,coef:R(1.4,r),radius:55,el:'holy',st:{stun:[.6]},inv:.25,buff:{dur:4,n:'Shield Charge',col:'#ffe08a',mods:{dr:15+3*r}},col:'#ffe9a0'})},
      {id:'p_cons',n:'Consecrate',icon:'✨',lvl:5,cd:12,mana:25,kind:'zone',d:'พื้นศักดิ์สิทธิ์ทำดาเมจศัตรูและฟื้นเลือดคุณขณะยืนอยู่ข้างใน',
        p:r=>({at:'self',range:0,radius:150+(r>=4?30:0),coef:R(.75,r),delay:.1,dur:5,tick:.5,el:'holy',heal:.012+.002*r,col:'#ffe9a0'})},
      {id:'p_nova',n:'Holy Nova',icon:'🌟',lvl:8,cd:6,mana:24,kind:'nova',d:'คลื่นแสงรอบตัว ทำดาเมจและฟื้นเลือดคุณ',
        p:r=>({radius:200,coef:R(1.8,r),el:'holy',selfHeal:.05+.01*r,col:'#fff0b0'})},
      {id:'p_divine',n:'Divine Shield',icon:'🔰',lvl:12,cd:24,mana:30,kind:'buff',d:'อมตะชั่วคราว ไม่รับดาเมจใดๆ',
        p:r=>({dur:2+.4*r,n:'Divine Shield',col:'#fff7c0',inv:true,mods:{}})},
      {id:'p_hammer',n:'Hammer of Justice',icon:'🔨',lvl:16,cd:8,mana:30,kind:'proj',d:'ขว้างค้อนสามเล่มทะลุ ทำให้ศัตรูสตัน',
        p:r=>({n:3+(r>=5?2:0),spread:.55,speed:430,coef:R(2.0,r),r:16,pierce:99,life:1.1,el:'holy',st:{stun:[.6]},col:'#ffe9a0',shape:'hammer'})},
      {id:'p_wrath',n:'Wrath of Heaven',icon:'☀️',lvl:20,cd:25,mana:45,kind:'strikes',d:'ฟ้าลงทัณฑ์ใส่ศัตรูใกล้ตัวหลายตัวติดกัน',
        p:r=>({n:6+r,range:540,coef:R(3.3,r),radius:90,el:'holy',col:'#fff3b0'})},
    ]
  },
  assassin: {
    n:'Shadowblade', th:'นักลอบสังหาร', icon:'🗡️', col:'#2ec4a6', life:90, lifeLv:10, mana:90, manaLv:3, speed:244,
    style:'คริติคอล · ความเร็ว · พิษ',
    desc:'เร็วที่สุด ดาเมจระเบิดจากคริติคอล พิษสะสม และ Shadow Step ถึงตัวเป้าหมายทันที',
    weapons:['Dagger','Kris','Stiletto','Shadow Fang'], wicon:'🗡️',
    basic:{n:'Stab',icon:'🗡️',cd:.38,kind:'arc',p:()=>({range:66,arc:1.7,coef:.78,el:'phys',knock:0,crit:10})},
    unique:{id:'u_ass',n:'Lethality',icon:'🎯',d:'+14% Crit Dmg และ +2% ความเร็วเดิน / แต้ม · +6% ดาเมจต่อศัตรูติดสถานะเลือด/พิษ',f:(s,r)=>{s.critDmg+=14*r;s.move+=2*r;s.vsDot+=6*r;}},
    skills:[
      {id:'a_step',n:'Shadow Step',icon:'🌑',lvl:1,cd:4,mana:12,kind:'step',d:'วาร์ปไปหลังศัตรูใกล้เคอร์เซอร์ และแทงคริสูง',
        p:r=>({range:480,coef:R(2.5,r),el:'shadow',crit:30,radius:80,col:'#7affd8'})},
      {id:'a_fan',n:'Fan of Knives',icon:'🔪',lvl:3,cd:4,mana:18,kind:'proj',d:'ปาใบมีดรอบทิศทาง พร้อมพิษ',
        p:r=>({n:12+(r>=3?4:0)+(r>=5?4:0),spread:TAU,speed:660,coef:R(.85,r),r:6,pierce:1,life:.5,el:'poison',st:{poison:[4,.3]},col:'#b8ffe8'})},
      {id:'a_venom',n:'Venom Strike',icon:'🧪',lvl:5,cd:3,mana:14,kind:'proj',d:'ปามีดพิษ สะสมพิษซ้อนได้มาก',
        p:r=>({n:r>=4?3:1,spread:.3,speed:920,coef:R(1.5,r),r:7,pierce:0,life:.7,el:'poison',st:{poison:[6,.7]},col:'#9be85a'})},
      {id:'a_smoke',n:'Smoke Bomb',icon:'💨',lvl:8,cd:14,mana:22,kind:'zone',d:'ควันบดบังสายตา ศัตรูในควันโจมตีพลาดและเชื่องช้า',
        p:r=>({at:'self',range:0,radius:150+(r>=4?30:0),coef:0,delay:.05,dur:4+r*.4,tick:.3,el:'shadow',st:{blind:[1],chill:[.6]},col:'#5a6a68',smoke:true})},
      {id:'a_flurry',n:'Blade Flurry',icon:'🌪️',lvl:12,cd:8,mana:25,kind:'spin',d:'หมุนฟันรัวมาก โอกาสคริสูง',
        p:r=>({dur:1.3+(r>=4?.4:0),tick:.1,radius:88,coef:R(.5,r),el:'phys',crit:15,col:'#c8fff0'})},
      {id:'a_mark',n:'Death Mark',icon:'🎴',lvl:16,cd:12,mana:20,kind:'mark',d:'ประทับตราตาย ศัตรูรับดาเมจเพิ่มและระเบิดเมื่อตาย',
        p:r=>({range:520,dur:10,vuln:1.3+.04*r,coef:R(2.6,r),radius:140,el:'shadow',col:'#ff5a8a'})},
      {id:'a_dance',n:'Shadow Dance',icon:'👤',lvl:20,cd:30,mana:35,kind:'buff',d:'เร่งความเร็ว โจมตีไว คริสูง ชั่วคราว',
        p:r=>({dur:8,n:'Shadow Dance',col:'#7affd8',mods:{move:35,aspd:25+5*r,crit:18+3*r,dr:10}})},
    ]
  }
};
const SK = {}; // all skills by id
for (const [cid, c] of Object.entries(CLASSES)) c.skills.forEach(s => { s.cls = cid; SK[s.id] = s; });

/* shared passives (spend skill points) */
const PASS = [
  {id:'p_brut',n:'Brutality',icon:'💢',d:'+6% ดาเมจ / แต้ม',f:(s,r)=>s.dmgPct+=6*r},
  {id:'p_vit',n:'Vitality',icon:'❤️',d:'+6% HP สูงสุด / แต้ม',f:(s,r)=>s.lifePct+=6*r},
  {id:'p_swift',n:'Swiftness',icon:'💨',d:'+3% ความเร็วเดิน +4% ความเร็วโจมตี / แต้ม',f:(s,r)=>{s.move+=3*r;s.aspd+=4*r;}},
  {id:'p_prec',n:'Precision',icon:'🎯',d:'+2% Crit +10% Crit Dmg / แต้ม',f:(s,r)=>{s.crit+=2*r;s.critDmg+=10*r;}},
  {id:'p_focus',n:'Focus',icon:'🔷',d:'+3% ลดคูลดาวน์ +12% มานา / แต้ม',f:(s,r)=>{s.cdr+=3*r;s.manaPct+=12*r;}},
  {id:'p_res',n:'Resilience',icon:'🛡️',d:'+40 เกราะ +1.5% ลดดาเมจ / แต้ม',f:(s,r)=>{s.armor+=40*r;s.dr+=1.5*r;}},
];
function passivesFor(cls) { return PASS.concat([CLASSES[cls].unique]); }

/* ============ affixes ============ */
const SLOTS = ['weapon','helm','chest','gloves','boots','ring1','ring2','amulet'];
const SLOT_N = {weapon:'อาวุธ',helm:'หมวก',chest:'เกราะ',gloves:'ถุงมือ',boots:'รองเท้า',ring:'แหวน',ring1:'แหวน',ring2:'แหวน',amulet:'สร้อย'};
const SLOT_ICON = {helm:'🪖',chest:'🦺',gloves:'🧤',boots:'🥾',ring:'💍',amulet:'📿'};
const BASES = {
  helm:['Cap','Helm','Crown','Hood'], chest:['Tunic','Mail','Plate','Robe'], gloves:['Gloves','Gauntlets','Grips','Wraps'],
  boots:['Boots','Greaves','Treads','Sandals'], ring:['Ring','Band','Signet','Loop'], amulet:['Amulet','Pendant','Talisman','Charm']
};
const AFFIX = {};
function A(id, lbl, lo, hi, slots, o = {}) { AFFIX[id] = Object.assign({id, lbl, lo, hi, slots, w: 10, pct: true, flat: false}, o); }
const ALLS = ['weapon','helm','chest','gloves','boots','ring','amulet'];
A('dmgPct','ดาเมจ',8,32,['weapon','gloves','ring','amulet'],{w:14});
A('crit','โอกาสคริติคอล',2,9,['weapon','gloves','ring','amulet','helm']);
A('critDmg','ดาเมจคริติคอล',15,65,['weapon','gloves','amulet','ring']);
A('aspd','ความเร็วโจมตี',5,16,['weapon','gloves','ring','boots']);
A('cdr','ลดคูลดาวน์',3,13,['helm','amulet','ring','chest']);
A('area','พื้นที่สกิล',6,22,['helm','ring','amulet','chest']);
A('ls','ดูดเลือด',1,4,['weapon','gloves','ring'],{w:6,dec:true});
A('dr','ลดดาเมจที่ได้รับ',2,8,['chest','helm','boots','gloves'],{w:8});
A('move','ความเร็วเดิน',5,16,['boots','amulet','gloves'],{w:8});
A('mf','โอกาสไอเทมดรอป (MF)',8,34,['ring','amulet','boots','helm'],{w:6});
A('gf','ทองที่ได้',12,50,['gloves','boots','ring','amulet'],{w:6});
A('lifePct','HP สูงสุด',5,16,['chest','helm','amulet'],{w:9});
A('allSkills','ระดับสกิลทั้งหมด',1,1,['amulet','helm','ring'],{w:1.6,pct:false,plain:true});
A('life','HP',14,34,ALLS,{pct:false,flat:true,w:14});
A('armor','เกราะ',14,40,['helm','chest','gloves','boots'],{pct:false,flat:true,w:14});
A('mana','มานา',10,28,['helm','amulet','ring','chest'],{pct:false,flat:true,w:9});
A('manaRegen','ฟื้นมานา/วิ',1,3,['amulet','chest','helm','ring'],{pct:false,w:7,dec:true,plain:true});
A('regen','ฟื้น HP/วิ',1,4,['chest','boots','amulet'],{pct:false,flat:true,w:7,plain:true});
A('loh','HP ต่อการโจมตี',1,4,['ring','gloves','weapon'],{pct:false,flat:true,w:7,plain:true});
for (const e of ['fire','cold','lightning','poison','holy','shadow','phys']) {
  A('e_' + e, 'ดาเมจ' + ELEM[e].n, 10, 42, ['weapon','ring','amulet','gloves'], {w: 6});
}
function affixText(k, v) {
  const a = AFFIX[k];
  if (k === 'allSkills') return `+${v} ระดับสกิลทั้งหมด`;
  const val = a.dec ? (+v).toFixed(1) : Math.round(v);
  return `+${val}${a.pct ? '%' : ''} ${a.lbl}`;
}

/* legendary powers */
const LEG = {
  extraProj:{d:'สกิลยิงกระสุนทุกอัน +1 ลูก',slots:['ring','amulet','weapon'],names:['Twin Fang','Splitting Star','Echo of Quiver']},
  pierce:{d:'กระสุนทะลุศัตรูเพิ่ม 2 ตัว',slots:['ring','weapon','gloves'],names:['Needle of Ages','Skewer Band','Longreach']},
  killExplode:{d:'ศัตรูที่ตายระเบิดสร้างดาเมจ 120% ของอาวุธ',slots:['helm','chest','amulet'],names:['Crown of Cinders','Pyre Heart','Carnage Mask']},
  chainOnHit:{d:'20% เมื่อโจมตีโดน ปล่อย Chain Lightning อัตโนมัติ',slots:['gloves','weapon','amulet'],names:['Stormcaller Grips','Thunderbound','Voltaic Core']},
  dashNova:{d:'การกระโดดหลบ (Space) ปล่อยคลื่นกระแทกรอบตัว',slots:['boots'],names:['Boots of the Quake','Stormstep Treads']},
  lowLife:{d:'+60% ดาเมจเมื่อ HP ต่ำกว่า 40%',slots:['chest','ring','amulet'],names:['Last Breath','Deathwish Band','Phoenix Husk']},
  killCdr:{d:'ฆ่าศัตรูลดคูลดาวน์ทุกสกิล 0.4 วิ',slots:['helm','gloves','ring','weapon'],names:['Hourglass Visor','Reaper’s Rhythm','Bloodclock']},
  bigArea:{d:'+35% พื้นที่สกิล',slots:['helm','chest','amulet','ring'],names:['Halo of Ruin','Wide Horizon','Sunburst Pendant']},
  freeCast:{d:'15% โอกาสใช้สกิลฟรี ไม่เสียมานาและไม่ติดคูลดาวน์',slots:['amulet','ring','weapon'],names:['Spendthrift','Gambler’s Eye','Infinite Loop']},
  critBurst:{d:'คริติคอลสร้างการระเบิดเล็กๆ รอบเป้าหมาย',slots:['weapon','gloves','ring'],names:['Spark of Ruin','Sunder','Starshatter']},
  glass:{d:'+80% ดาเมจ แต่ HP สูงสุด -30%',slots:['ring','amulet','helm','chest'],names:['Glass Cannon Ring','Razor Wire Mail','Fragile Crown']},
  thorns:{d:'สะท้อนดาเมจ 150% ของอาวุธใส่ศัตรูที่โจมตีคุณ',slots:['chest','boots','gloves'],names:['Briar Mantle','Spiked Carapace','Hedgehog Coat']},
  manaShield:{d:'20% ของดาเมจที่ได้รับ จะถูกหักจากมานาแทน',slots:['chest','helm','amulet'],names:['Veil of Mind','Blue Aegis','Arcane Ward']},
};

/* ============ enemies & world ============ */
const ZONES = [
  {n:'Ashen Crypt',th:'สุสานเถ้าถ่าน',bg:'#16151c',tile:'#22202b',acc:'#8f84b0',mob:['husk','imp','archer','brute']},
  {n:'Ember Depths',th:'ขุมนรกไฟ',bg:'#211110',tile:'#34191a',acc:'#ff7a3d',mob:['husk','imp','hexer','bloat','brute']},
  {n:'Frozen Hollow',th:'หุบเหวน้ำแข็ง',bg:'#0f1923',tile:'#182a3b',acc:'#6fd0ff',mob:['husk','imp','archer','hexer','brute']},
  {n:'Rotwood',th:'ป่าเน่าเปื่อย',bg:'#111b13',tile:'#1a2c1e',acc:'#8be04a',mob:['husk','imp','bloat','archer','brute']},
  {n:'Void Spire',th:'หอคอยว่างเปล่า',bg:'#150e24',tile:'#221637',acc:'#b070ff',mob:['imp','hexer','archer','bloat','brute']},
];
const ET = {
  husk:{n:'Husk',hp:1,dmg:1,spd:58,r:13,xp:1,ai:'melee',col:'#8a9a78',reach:12,minF:1},
  imp:{n:'Imp',hp:.45,dmg:.65,spd:118,r:9,xp:.6,ai:'melee',col:'#c94a4a',reach:8,minF:1},
  archer:{n:'Cultist',hp:.7,dmg:.9,spd:72,r:11,xp:1.1,ai:'ranged',col:'#9a7a58',range:400,minF:2},
  brute:{n:'Brute',hp:3.4,dmg:1.9,spd:46,r:21,xp:3,ai:'brute',col:'#7a6a60',minF:3},
  hexer:{n:'Hexer',hp:.85,dmg:1.15,spd:62,r:12,xp:1.4,ai:'caster',col:'#6a5aa0',range:360,minF:4},
  bloat:{n:'Bloat',hp:1.3,dmg:2.4,spd:70,r:16,xp:1.5,ai:'bloat',col:'#b8c04a',minF:5},
};
const EAFFIX = {
  swift:{n:'Swift',c:'#6fe0ff'}, vampiric:{n:'Vampiric',c:'#ff5a7a'}, volatile:{n:'Volatile',c:'#ffa040'},
  shielded:{n:'Shielded',c:'#b0b8ff'}, frenzied:{n:'Frenzied',c:'#ff7050'},
};
const BOSSES = [
  {id:'gorrak',n:'Gorrak, the Bone Tyrant',th:'ทรราชกระดูก',col:'#e5dcc0',r:46,spd:74,hpm:46,dmg:1.4},
  {id:'vessa',n:'Vessa, the Ember Queen',th:'ราชินีเพลิง',col:'#ff7a3d',r:36,spd:70,hpm:52,dmg:1.3},
  {id:'hollow',n:'The Hollow King',th:'ราชันย์กลวง',col:'#b070ff',r:40,spd:60,hpm:58,dmg:1.35},
];
