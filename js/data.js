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
/* ===== extra active skills: every class now has 16 ===== */
const EXTRA_SKILLS = {
  warrior: [
    {id:'w_leap',n:'Heroic Leap',icon:'🦘',lvl:2,cd:8,mana:18,kind:'dash',d:'กระโดดไปข้างหน้า ลงพื้นสร้างแรงกระแทกสตัน',
      p:r=>({dist:360,coef:0,radius:40,el:'phys',inv:.5,col:'#ffd0a0',land:{radius:140+(r>=4?30:0),coef:R(2.3,r),el:'phys',st:{stun:[.8]},col:'#ffb070'}})},
    {id:'w_cleave',n:'Cleaving Strike',icon:'🪓',lvl:4,cd:3,mana:10,kind:'arc',d:'ฟันกว้างสองครั้งติด โดนศัตรูหลายตัวพร้อมกัน',
      p:r=>({range:112,arc:3.4,coef:R(1.4,r),el:'phys',hits:2,knock:50})},
    {id:'w_shock',n:'Shockwave',icon:'〰️',lvl:6,cd:9,mana:24,kind:'nova',d:'คลื่นกระแทก 3 ระลอกติด',
      p:r=>({radius:190,coef:R(.9,r),el:'phys',waves:3,st:{stun:[.35]},shake:6,col:'#e8b080'})},
    {id:'w_hook',n:'Chain Hook',icon:'⛓️',lvl:10,cd:11,mana:20,kind:'nova',d:'ดึงศัตรูรอบข้างเข้ามารวมกัน (ต่อคอมโบกับ Whirlwind)',
      p:r=>({radius:300+(r>=4?50:0),coef:R(1.2,r),el:'phys',pull:170,col:'#c0c0d0'})},
    {id:'w_exec',n:'Executioner',icon:'🗡️',lvl:14,cd:6,mana:22,kind:'arc',d:'ฟันเดี่ยวหนักมาก คริติคอลสูง',
      p:r=>({range:104,arc:1.7,coef:R(4.0,r),el:'phys',crit:25+(r>=3?10:0),knock:80,st:{bleed:[4,.5]}})},
    {id:'w_roar',n:'Battle Roar',icon:'🦁',lvl:18,cd:20,mana:26,kind:'buff',d:'คำรามฟื้น HP ทันทีและลดดาเมจที่ได้รับ',
      p:r=>({dur:6,n:'Battle Roar',col:'#ffb060',heal:.15+.03*r,mods:{dr:20+3*r}})},
    {id:'w_axes',n:'Whirling Axes',icon:'🪃',lvl:24,cd:5,mana:20,kind:'proj',d:'ขว้างขวานบูมเมอแรง 3 เล่ม ทะลุและวนกลับ',
      p:r=>({n:3,spread:1.1,speed:620,coef:R(1.7,r),r:14,pierce:99,life:1.2,el:'phys',ret:true,st:{bleed:[3,.3]},col:'#d0d0d8',shape:'hammer'})},
    {id:'w_quake',n:'Earthshatter',icon:'🌋',lvl:28,cd:14,mana:36,kind:'zone',d:'พื้นแตกหลายจุดรอบเป้าหมาย สตัน',
      p:r=>({at:'cursor',range:500,radius:105,coef:R(2.4,r),delay:.4,dur:0,tick:0,el:'phys',count:5+(r>=5?2:0),spread:230,stag:.13,st:{stun:[1.0]},col:'#c08850',shake:8,beam:true})},
    {id:'w_unstop',n:'Unstoppable',icon:'🛡️',lvl:32,cd:28,mana:30,kind:'buff',d:'อึดไม่หยุด! ลดดาเมจมาก เดินไว ดาเมจเพิ่ม',
      p:r=>({dur:6+r*.4,n:'Unstoppable',col:'#ffd070',mods:{dr:35+3*r,move:30,dmgPct:25+5*r}})},
  ],
  ranger: [
    {id:'r_seek',n:'Seeker Arrows',icon:'🧿',lvl:2,cd:3,mana:14,kind:'proj',d:'ลูกธนู 3 ลูกตามล็อกเป้าหมาย',
      p:r=>({n:3+(r>=5?2:0),spread:.8,speed:520,coef:R(1.0,r),r:6,pierce:0,life:1.4,el:'phys',homing:3.2,col:'#c8ffa0'})},
    {id:'r_boom',n:'Boomerang Blade',icon:'🪃',lvl:4,cd:3.5,mana:12,kind:'proj',d:'ใบมีดบูมเมอแรง ทะลุไปและวนกลับมา',
      p:r=>({n:1+(r>=4?1:0),spread:.3,speed:720,coef:R(1.5,r),r:13,pierce:99,life:1.2,el:'phys',ret:true,col:'#e8e8f0',shape:'hammer'})},
    {id:'r_turret',n:'Arrow Turret',icon:'🏗️',lvl:6,cd:12,mana:24,kind:'summon',d:'ตั้งป้อมยิงอัตโนมัติ (สูงสุด 2 ป้อม)',
      p:r=>({type:'totem',n:1,dur:12+(r>=3?4:0),coef:R(.85,r),rate:.45,el:'phys',cap:2})},
    {id:'r_flip',n:'Backflip Shot',icon:'🤸',lvl:10,cd:5,mana:10,kind:'dash',d:'ตีลังกาถอยหลัง อมตะชั่วครู่ ยิงเร็วขึ้น',
      p:r=>({dist:290,coef:0,radius:0,el:'phys',rev:true,inv:.45,buff:{dur:3,n:'Backflip',col:'#bfffd0',mods:{aspd:20+4*r,move:15}},col:'#fff'})},
    {id:'r_cloud',n:'Venom Cloud',icon:'🟢',lvl:14,cd:11,mana:26,kind:'zone',d:'กลุ่มก๊าซพิษลอยค้างพื้นที่ สะสมพิษ',
      p:r=>({at:'cursor',range:520,radius:140,coef:R(.5,r),delay:.2,dur:5,tick:.45,el:'poison',st:{poison:[4,.4]},col:'#7ad04a'})},
    {id:'r_frag',n:'Frag Arrow',icon:'🎇',lvl:18,cd:5,mana:22,kind:'proj',d:'ลูกธนูแตกเป็นเศษกระจายรอบเมื่อโดน',
      p:r=>({n:1,spread:0,speed:800,coef:R(1.5,r),r:8,pierce:0,life:.8,el:'fire',st:{burn:[3,.3]},split:8+(r>=4?4:0),col:'#ffb060'})},
    {id:'r_focus',n:"Hunter's Focus",icon:'👁️',lvl:24,cd:22,mana:25,kind:'buff',d:'โฟกัสล่าเหยื่อ: คริติคอลและความเร็วโจมตีพุ่ง',
      p:r=>({dur:8,n:'Focus',col:'#ffe070',mods:{crit:15+3*r,critDmg:40,aspd:20+4*r}})},
    {id:'r_hail',n:'Bullet Hail',icon:'💨',lvl:28,cd:14,mana:36,kind:'proj',d:'ห่าธนูรัวสุ่มทิศหน้า 5 ระลอก',
      p:r=>({n:7,spread:1.1,rand:true,waves:5,wi:.13,speed:820,coef:R(.85,r),r:6,pierce:1,life:.8,el:'phys',col:'#fff0b0'})},
    {id:'r_volley',n:'Ice Volley',icon:'🧊',lvl:32,cd:8,mana:28,kind:'proj',d:'ลูกธนูน้ำแข็ง 7 ลูกเป็นพัดทะลุ ชะลอศัตรู',
      p:r=>({n:7,spread:.9,speed:780,coef:R(1.4,r),r:7,pierce:2,life:.9,el:'cold',st:{chill:[3]},col:'#bfeaff'})},
  ],
  mage: [
    {id:'m_missile',n:'Arcane Missiles',icon:'✴️',lvl:2,cd:4,mana:18,kind:'proj',d:'ลูกพลัง 5 ลูกตามล็อกเป้าหมาย',
      p:r=>({n:5,spread:.9,speed:500,coef:R(.75,r),r:6,pierce:0,life:1.5,el:'lightning',homing:3.8,col:'#ffe6ff'})},
    {id:'m_wall',n:'Flame Wall',icon:'🔥',lvl:4,cd:10,mana:22,kind:'zone',d:'พื้นที่ไฟลุกไหม้ต่อเนื่อง',
      p:r=>({at:'cursor',range:520,radius:115+(r>=4?25:0),coef:R(.65,r),delay:.2,dur:5,tick:.3,el:'fire',st:{burn:[3,.35]},col:'#ff7a30'})},
    {id:'m_blizz',n:'Blizzard',icon:'🌨️',lvl:6,cd:14,mana:32,kind:'zone',d:'พายุหิมะหลายจุด ชะลอและทำดาเมจต่อเนื่อง',
      p:r=>({at:'cursor',range:520,radius:95,coef:R(.55,r),delay:.2,dur:4,tick:.4,el:'cold',count:5,spread:200,stag:.1,st:{chill:[2]},col:'#aee8ff'})},
    {id:'m_static',n:'Static Field',icon:'⚡',lvl:10,cd:12,mana:24,kind:'zone',d:'สนามไฟฟ้ารอบตัว ช็อตศัตรูให้ชะงัก',
      p:r=>({at:'self',range:0,radius:175,coef:R(.6,r),delay:.1,dur:5,tick:.4,el:'lightning',st:{stun:[.25]},col:'#fff07a'})},
    {id:'m_ward',n:'Mana Shield',icon:'🔰',lvl:14,cd:16,mana:20,kind:'buff',d:'โล่พลังงาน ดูดซับดาเมจและฟื้นมานาเร็ว',
      p:r=>({dur:10,n:'Mana Shield',col:'#7ab8ff',shield:.3+.05*r,mods:{dr:10,manaRegen:5+r}})},
    {id:'m_tower',n:'Storm Turret',icon:'🗼',lvl:18,cd:16,mana:30,kind:'summon',d:'ทูเร็ตสายฟ้ายิงศัตรูใกล้เคียงอัตโนมัติ',
      p:r=>({type:'totem',n:1,dur:12+(r>=3?4:0),coef:R(1.5,r),rate:.6,el:'lightning',cap:2})},
    {id:'m_well',n:'Gravity Well',icon:'🌀',lvl:24,cd:14,mana:30,kind:'zone',d:'หลุมแรงโน้มถ่วงดูดศัตรูเข้าหากัน (ต่อคอมโบ AoE)',
      p:r=>({at:'cursor',range:520,radius:210,coef:R(.5,r),delay:.2,dur:3,tick:.3,el:'shadow',pull:55,col:'#7a4ac0'})},
    {id:'m_inferno',n:'Inferno',icon:'🌋',lvl:28,cd:12,mana:34,kind:'nova',d:'คลื่นไฟ 4 ระลอกรอบตัว',
      p:r=>({radius:215,coef:R(1.2,r),el:'fire',waves:4,st:{burn:[3,.4]},shake:5,col:'#ff6a20'})},
    {id:'m_chrono',n:'Chrono Surge',icon:'⏳',lvl:32,cd:30,mana:40,kind:'buff',d:'บิดเวลา: คูลดาวน์ลด ร่ายและเดินเร็วขึ้น',
      p:r=>({dur:7+r*.4,n:'Chrono',col:'#c8a8ff',mods:{cdr:25+3*r,aspd:30,move:20}})},
  ],
  necro: [
    {id:'n_mage',n:'Raise Skeletal Mage',icon:'🧙',lvl:2,cd:6,mana:22,kind:'summon',d:'เรียกโครงกระดูกจอมเวทยิงจากระยะไกล',
      p:r=>({type:'mage',n:1+(r>=3?1:0)+(r>=5?1:0),dur:30,coef:R(1.0,r),el:'shadow',cap:3})},
    {id:'n_hound',n:'Bone Hounds',icon:'🐺',lvl:4,cd:9,mana:20,kind:'summon',d:'เรียกหมาโครงกระดูกวิ่งเร็ว 3 ตัว',
      p:r=>({type:'hound',n:3,dur:20,coef:R(.7,r),el:'phys',cap:6})},
    {id:'n_nova',n:'Bone Nova',icon:'☠️',lvl:6,cd:5,mana:18,kind:'nova',d:'คลื่นกระดูกระเบิดรอบตัว',
      p:r=>({radius:190+(r>=4?30:0),coef:R(1.5,r),el:'shadow',col:'#e9e0f7'})},
    {id:'n_desec',n:'Desecrate',icon:'🪦',lvl:10,cd:12,mana:24,kind:'zone',d:'พื้นที่แห่งความตาย ทำดาเมจและวางพิษ',
      p:r=>({at:'cursor',range:520,radius:160,coef:R(.65,r),delay:.2,dur:6,tick:.5,el:'shadow',st:{poison:[4,.35]},col:'#6a3a8a'})},
    {id:'n_skull',n:'Skull Missiles',icon:'💀',lvl:14,cd:3,mana:16,kind:'proj',d:'กะโหลกบินตามเป้า 3 ลูก',
      p:r=>({n:3+(r>=5?2:0),spread:.9,speed:460,coef:R(1.3,r),r:8,pierce:0,life:1.5,el:'shadow',homing:3,col:'#efe6ff'})},
    {id:'n_totem',n:'Soul Totem',icon:'🗿',lvl:18,cd:14,mana:28,kind:'summon',d:'โทเท็มวิญญาณยิงศัตรูอัตโนมัติ',
      p:r=>({type:'totem',n:1,dur:14,coef:R(1.25,r),rate:.5,el:'shadow',cap:2})},
    {id:'n_scream',n:'Dread Scream',icon:'😱',lvl:24,cd:12,mana:26,kind:'nova',d:'เสียงร้องหวาดผวา ศัตรูช้าลงและรับดาเมจเพิ่ม',
      p:r=>({radius:290,coef:R(.8,r),el:'shadow',st:{chill:[3],vuln:[5,1.2+.03*r]},col:'#a070d0'})},
    {id:'n_pact',n:'Dark Pact',icon:'📜',lvl:28,cd:24,mana:30,kind:'buff',d:'พันธสัญญามืด: มินเนียนและตัวคุณแรงขึ้นมาก',
      p:r=>({dur:10,n:'Dark Pact',col:'#c58bff',mods:{dmgPct:30+5*r,minDmg:50+10*r,ls:5}})},
    {id:'n_harvest',n:'Soul Harvest',icon:'🩸',lvl:32,cd:14,mana:36,kind:'zone',d:'เก็บเกี่ยววิญญาณ ระเบิดศพทุกศพรอบตัวเป็นวงกว้าง',
      p:r=>({at:'self',range:0,radius:330,coef:R(1.5,r),delay:.2,dur:0,tick:0,el:'shadow',corpse:R(.7,r),col:'#b070ff',shake:8})},
  ],
  paladin: [
    {id:'p_bless',n:'Blessing of Might',icon:'🙏',lvl:2,cd:18,mana:18,kind:'buff',d:'พรแห่งพลัง เพิ่มดาเมจและคริติคอล',
      p:r=>({dur:12,n:'Blessing',col:'#ffe9a0',mods:{dmgPct:20+5*r,crit:6+r}})},
    {id:'p_blade',n:'Holy Blade',icon:'⚔️',lvl:4,cd:3.5,mana:12,kind:'arc',d:'ฟันแสงสองครั้งติด',
      p:r=>({range:118,arc:2.5,coef:R(1.5,r),el:'holy',hits:2,knock:40})},
    {id:'p_lance',n:'Radiant Lance',icon:'🔆',lvl:6,cd:3,mana:14,kind:'proj',d:'หอกแสงพุ่งทะลุทุกอย่าง',
      p:r=>({n:1+(r>=5?2:0),spread:.2,speed:1150,coef:R(2.4,r),r:11,pierce:99,life:.9,el:'holy',col:'#fff3b0',shape:'spear'})},
    {id:'p_leap',n:'Judgment Leap',icon:'🦅',lvl:10,cd:8,mana:20,kind:'dash',d:'กระโดดพุ่งลงลงทัณฑ์ สตันศัตรู',
      p:r=>({dist:330,coef:0,radius:40,el:'holy',inv:.45,col:'#fff3b0',land:{radius:135+(r>=4?25:0),coef:R(2.3,r),el:'holy',st:{stun:[.7]},col:'#ffe9a0'}})},
    {id:'p_bulwark',n:'Bulwark',icon:'🧱',lvl:14,cd:18,mana:20,kind:'buff',d:'ป้อมปราการ ลดดาเมจ เกราะสูง ฟื้นเลือดต่อเนื่อง',
      p:r=>({dur:10,n:'Bulwark',col:'#c8d0e0',mods:{dr:22+3*r,armor:120+30*r,regen:4+r}})},
    {id:'p_chains',n:'Chains of Light',icon:'🔗',lvl:18,cd:11,mana:22,kind:'nova',d:'โซ่แสงดึงศัตรูเข้ามาและตรึงไว้',
      p:r=>({radius:310,coef:R(1.0,r),el:'holy',pull:150,st:{stun:[1.0]},col:'#fff3b0'})},
    {id:'p_orbs',n:'Sacred Orbs',icon:'🔮',lvl:24,cd:7,mana:26,kind:'proj',d:'ลูกแสง 6 ลูกพุ่งออกรอบตัวแล้วตามล็อกเป้า',
      p:r=>({n:6,spread:TAU,speed:320,coef:R(1.4,r),r:9,pierce:1,life:1.7,el:'holy',homing:3,col:'#fff0b0',shape:'orb'})},
    {id:'p_fury',n:"Heaven's Fury",icon:'🌩️',lvl:28,cd:13,mana:34,kind:'zone',d:'ลำแสงฟ้าลงหลายจุดรอบเป้าหมาย',
      p:r=>({at:'cursor',range:520,radius:88,coef:R(1.9,r),delay:.3,dur:0,tick:0,el:'holy',count:7,spread:250,stag:.1,st:{stun:[.4]},col:'#fff3b0',beam:true})},
    {id:'p_sanct',n:'Sanctuary',icon:'⛪',lvl:32,cd:28,mana:40,kind:'zone',d:'พื้นที่ศักดิ์สิทธิ์ ฟื้นเลือดแรงและทำดาเมจศัตรู',
      p:r=>({at:'self',range:0,radius:195,coef:R(.6,r),delay:.1,dur:6,tick:.4,el:'holy',heal:.03+.004*r,col:'#ffeaa0'})},
  ],
  assassin: [
    {id:'a_shuri',n:'Shuriken',icon:'✴️',lvl:2,cd:1.8,mana:8,kind:'proj',d:'ปามีดสั้น 3 ลูกต่อเนื่อง',
      p:r=>({n:3,spread:.4,speed:920,coef:R(.9,r),r:5,pierce:1,life:.7,el:'phys',col:'#dfe8e8'})},
    {id:'a_roll',n:'Shadow Roll',icon:'🌀',lvl:4,cd:5,mana:8,kind:'dash',d:'กลิ้งหลบถอยหลัง อมตะ และคริติคอลเพิ่ม',
      p:r=>({dist:300,coef:0,radius:0,el:'phys',rev:true,inv:.5,buff:{dur:3,n:'Shadow Roll',col:'#7affd8',mods:{crit:12+3*r,move:15}},col:'#7affd8'})},
    {id:'a_garrote',n:'Garrote',icon:'🧵',lvl:6,cd:3,mana:12,kind:'arc',d:'แทงบาดแผลเลือดไหลหนัก คริสูง',
      p:r=>({range:72,arc:1.5,coef:R(1.6,r),el:'phys',crit:20,st:{bleed:[5,.8]},knock:0})},
    {id:'a_spike',n:'Spike Trap',icon:'📍',lvl:10,cd:7,mana:16,kind:'zone',d:'วางกับดักหนามระเบิด ดาเมจสูงและสตัน',
      p:r=>({at:'cursor',range:480,radius:95,coef:R(3.1,r),delay:.5,dur:0,tick:0,el:'phys',st:{bleed:[4,.5],stun:[.9]},col:'#c0c0c0'})},
    {id:'a_clones',n:'Shadow Clones',icon:'👥',lvl:14,cd:18,mana:24,kind:'summon',d:'แยกร่างเงา 2 ร่างวิ่งช่วยโจมตี',
      p:r=>({type:'hound',n:2+(r>=4?1:0),dur:12,coef:R(1.0,r),el:'shadow',cap:4})},
    {id:'a_powder',n:'Flash Powder',icon:'💥',lvl:18,cd:10,mana:14,kind:'nova',d:'ผงแฟลชทำให้ศัตรูตาบอดและชะงัก',
      p:r=>({radius:205,coef:R(.6,r),el:'phys',st:{blind:[4],stun:[.8]},col:'#ffffff'})},
    {id:'a_dagger',n:'Dagger Storm',icon:'🗡️',lvl:24,cd:9,mana:26,kind:'proj',d:'พายุมีดพิษสุ่มทิศหน้า 4 ระลอก',
      p:r=>({n:5,spread:1.5,rand:true,waves:4,wi:.12,speed:900,coef:R(.95,r),r:6,pierce:1,life:.6,el:'poison',st:{poison:[3,.3]},col:'#b8ffa8'})},
    {id:'a_assassinate',n:'Assassinate',icon:'☠️',lvl:28,cd:14,mana:24,kind:'step',d:'วาร์ปไปสังหารเป้าหมายไกล แทงคริรุนแรง',
      p:r=>({range:620,coef:R(5.0,r),el:'shadow',crit:60,radius:90,col:'#ff5a8a'})},
    {id:'a_plague',n:'Plague Cloud',icon:'☣️',lvl:32,cd:14,mana:28,kind:'zone',d:'เมฆโรคระบาดสะสมพิษหนัก (ต่อคอมโบกับ Lethality)',
      p:r=>({at:'cursor',range:520,radius:170,coef:R(.5,r),delay:.2,dur:6,tick:.4,el:'poison',st:{poison:[4,.6]},col:'#6ac04a'})},
  ],
};
for (const [cid, list] of Object.entries(EXTRA_SKILLS)) { CLASSES[cid].skills.push(...list); CLASSES[cid].skills.sort((a, b) => a.lvl - b.lvl); }

/* ===== wave 2: 9 more active skills per class → 25 each ===== */
const EXTRA_SKILLS2 = {
  warrior: [
    {id:'w_bash',n:'Shield Bash',icon:'🛡️',lvl:7,cd:5,mana:12,kind:'arc',d:'กระแทกโล่ สตันนานและผลักไกล',
      p:r=>({range:84,arc:1.7,coef:R(2.0,r),el:'phys',st:{stun:[1.2+.1*r]},knock:130})},
    {id:'w_jav',n:'Javelin Volley',icon:'🏹',lvl:9,cd:4,mana:16,kind:'proj',d:'ขว้างหอก 5 เล่มเป็นพัด ทะลุ เลือดไหล',
      p:r=>({n:5,spread:.7,speed:900,coef:R(1.0,r),r:8,pierce:3,life:.7,el:'phys',st:{bleed:[3,.3]},col:'#e8e8e8',shape:'spear'})},
    {id:'w_scythe',n:'Scything Blades',icon:'🔥',lvl:11,cd:10,mana:26,kind:'spin',d:'หมุนใบมีดเพลิงยาวนาน ติดไฟ',
      p:r=>({dur:2.2,tick:.15,radius:115+(r>=4?20:0),coef:R(.55,r),el:'fire',st:{burn:[3,.35]},col:'#ff9a50'})},
    {id:'w_blood',n:'Blood Offering',icon:'🩸',lvl:13,cd:16,mana:14,kind:'buff',d:'สังเวยเลือด ดูดเลือดและดาเมจสูงขึ้น ฟื้น HP ทันที',
      p:r=>({dur:8,n:'Blood Offering',col:'#ff4060',heal:.12,mods:{ls:8+2*r,dmgPct:15+5*r}})},
    {id:'w_stomp',n:'Seismic Stomp',icon:'🦶',lvl:16,cd:6,mana:14,kind:'nova',d:'กระทืบพื้นรัศมีเล็ก 2 ระลอก สตัน',
      p:r=>({radius:125,coef:R(1.8,r),el:'phys',waves:2,st:{stun:[.6]},shake:7,col:'#d0a070'})},
    {id:'w_banner',n:'War Banner',icon:'🚩',lvl:22,cd:20,mana:28,kind:'zone',d:'ปักธงรบ ฟื้น HP คุณขณะอยู่ในรัศมีและทำดาเมจเบาๆ',
      p:r=>({at:'cursor',range:400,radius:220,coef:R(.4,r),delay:.2,dur:10,tick:.5,el:'phys',heal:.012+.002*r,col:'#ffcf5a'})},
    {id:'w_pounce',n:'Savage Leap',icon:'🐅',lvl:36,cd:9,mana:24,kind:'dash',d:'กระโดดไกล ลงพื้นรุนแรง ฉีกเลือดไหลและสตัน',
      p:r=>({dist:430,coef:0,radius:40,el:'phys',inv:.55,col:'#ffb070',land:{radius:170,coef:R(3.2,r),el:'phys',st:{stun:[1.0],bleed:[4,.5]},col:'#ff9060'}})},
    {id:'w_barrier',n:'Blade Barrier',icon:'⚙️',lvl:40,cd:20,mana:34,kind:'spin',d:'กำแพงใบมีดหมุนรอบตัวนาน 4 วินาที',
      p:r=>({dur:4,tick:.25,radius:140,coef:R(.7,r),el:'phys',st:{bleed:[3,.3]},col:'#d0d8e8'})},
    {id:'w_titan',n:"Titan's Wrath",icon:'👊',lvl:45,cd:22,mana:44,kind:'nova',d:'คลื่นกระแทกยักษ์ 5 ระลอกติด',
      p:r=>({radius:235,coef:R(1.5,r),el:'phys',waves:5,st:{stun:[.5]},shake:9,col:'#ffb060'})},
  ],
  ranger: [
    {id:'r_snipe',n:'Snipe',icon:'🔭',lvl:7,cd:6,mana:18,kind:'proj',d:'ยิงลูกเดียวไกลมาก ทะลุทุกตัว คริติคอลสูง',
      p:r=>({n:1,spread:0,speed:1500,coef:R(4.5,r),r:9,pierce:99,life:.9,el:'phys',crit:30,col:'#ffffff',shape:'spear'})},
    {id:'r_twin',n:'Twin Shot',icon:'✌️',lvl:9,cd:2,mana:12,kind:'proj',d:'ยิงคู่ต่อเนื่อง 3 ระลอก',
      p:r=>({n:2,spread:.12,waves:3,wi:.12,speed:850,coef:R(.9,r),r:6,pierce:0,life:.7,el:'phys',col:'#d8f0c0'})},
    {id:'r_incend',n:'Incendiary Rain',icon:'🔥',lvl:11,cd:13,mana:30,kind:'zone',d:'ฝนธนูเพลิงตกหลายจุด ติดไฟ',
      p:r=>({at:'cursor',range:540,radius:100,coef:R(.4,r),delay:.2,dur:3,tick:.35,el:'fire',count:4,spread:180,stag:.15,st:{burn:[3,.3]},col:'#ff8a40'})},
    {id:'r_thorn',n:'Thorn Trap',icon:'🌵',lvl:13,cd:6,mana:14,kind:'zone',d:'กับดักหนามระเบิด เลือดไหลและชะงัก',
      p:r=>({at:'cursor',range:500,radius:100,coef:R(2.6,r),delay:.5,dur:0,tick:0,el:'phys',st:{bleed:[4,.5],stun:[.7]},col:'#8ac060'})},
    {id:'r_cripple',n:'Crippling Shot',icon:'🧊',lvl:16,cd:4,mana:14,kind:'proj',d:'ยิงตรึงขา ศัตรูช้าลงและชะงัก',
      p:r=>({n:1,spread:0,speed:900,coef:R(1.6,r),r:8,pierce:1,life:.8,el:'cold',st:{chill:[4],stun:[.8]},col:'#aee8ff'})},
    {id:'r_hawk',n:'Spirit Hawk',icon:'🦅',lvl:22,cd:18,mana:26,kind:'summon',d:'เรียกเหยี่ยววิญญาณ 2 ตัวโจมตีจากระยะไกล',
      p:r=>({type:'mage',n:2,dur:20,coef:R(.9,r),el:'phys',cap:3})},
    {id:'r_spiral',n:'Death Spiral',icon:'🌀',lvl:36,cd:16,mana:40,kind:'proj',d:'ยิงธนูรอบตัว 3 ระลอกหมุนวน',
      p:r=>({n:24,spread:TAU,waves:3,wi:.18,speed:640,coef:R(.8,r),r:6,pierce:1,life:.9,el:'phys',col:'#fff0b0'})},
    {id:'r_wolf',n:'Call Wolves',icon:'🐺',lvl:40,cd:20,mana:30,kind:'summon',d:'เรียกหมาป่า 3 ตัววิ่งไล่กัด',
      p:r=>({type:'hound',n:3,dur:20,coef:R(.9,r),el:'phys',cap:5})},
    {id:'r_apex',n:'Apex Predator',icon:'🐆',lvl:45,cd:30,mana:40,kind:'buff',d:'ผู้ล่าสูงสุด: ดาเมจ ความเร็ว คริ พุ่งสูงมาก',
      p:r=>({dur:10,n:'Apex Predator',col:'#ffd070',mods:{aspd:35+3*r,dmgPct:35+4*r,move:25,crit:18}})},
  ],
  mage: [
    {id:'m_frost',n:'Frost Bolt',icon:'❄️',lvl:7,cd:1.5,mana:12,kind:'proj',d:'ลูกน้ำแข็งระเบิดเล็ก ชะลอศัตรู',
      p:r=>({n:1,spread:0,speed:700,coef:R(1.0,r),r:8,pierce:0,life:1,el:'cold',st:{chill:[3]},aoe:65,aoeCoef:R(1.5,r),col:'#bfeaff'})},
    {id:'m_strike',n:'Lightning Strike',icon:'🌩️',lvl:9,cd:4,mana:18,kind:'zone',d:'ฟ้าผ่าลงเคอร์เซอร์ ดาเมจสูง สตันสั้น',
      p:r=>({at:'cursor',range:580,radius:85,coef:R(3.0,r),delay:.22,dur:0,tick:0,el:'lightning',st:{stun:[.5]},col:'#fff07a',beam:true})},
    {id:'m_armor',n:'Frost Armor',icon:'🧥',lvl:11,cd:16,mana:20,kind:'buff',d:'เกราะน้ำแข็ง ดูดซับดาเมจและลดดาเมจ',
      p:r=>({dur:12,n:'Frost Armor',col:'#9fe4ff',shield:.25+.04*r,mods:{dr:12+2*r}})},
    {id:'m_combust',n:'Combustion',icon:'💥',lvl:13,cd:7,mana:20,kind:'nova',d:'จุดระเบิดรอบตัว ติดไฟรุนแรง',
      p:r=>({radius:205,coef:R(1.0,r),el:'fire',st:{burn:[5,.8]},shake:5,col:'#ff7a30'})},
    {id:'m_phase',n:'Frost Blink',icon:'🌫️',lvl:16,cd:4,mana:8,kind:'blink',d:'วาร์ปสั้นๆ ทิ้งระเบิดน้ำแข็งไว้',
      p:r=>({dist:320,coef:R(.9,r),radius:115,el:'cold',col:'#aee8ff'})},
    {id:'m_forb',n:'Fire Orbs',icon:'🟠',lvl:22,cd:8,mana:28,kind:'proj',d:'ลูกไฟ 4 ลูกลอยรอบตัวแล้วตามเป้า ระเบิดเมื่อโดน',
      p:r=>({n:4,spread:TAU,speed:270,coef:R(.8,r),r:10,pierce:0,life:2,el:'fire',homing:2.6,aoe:75,aoeCoef:R(1.3,r),st:{burn:[3,.35]},col:'#ff9040'})},
    {id:'m_barrage',n:'Arcane Barrage',icon:'🎆',lvl:36,cd:12,mana:36,kind:'proj',d:'กระสุนอาร์เคนรัว 8 ระลอก ตามเป้าอ่อนๆ',
      p:r=>({n:3,spread:.7,rand:true,waves:8,wi:.1,speed:900,coef:R(.9,r),r:6,pierce:0,life:1,el:'lightning',homing:1.6,col:'#ffe6ff'})},
    {id:'m_ftotem',n:'Flame Turret',icon:'🏮',lvl:40,cd:14,mana:32,kind:'summon',d:'ทูเร็ตไฟยิงเร็ว ตั้งได้ 3 อัน',
      p:r=>({type:'totem',n:1,dur:14,coef:R(1.5,r),rate:.4,el:'fire',cap:3})},
    {id:'m_apoc',n:'Apocalypse',icon:'☄️',lvl:45,cd:28,mana:60,kind:'zone',d:'อุกกาบาต 12 ลูกถล่มทั้งพื้นที่',
      p:r=>({at:'cursor',range:520,radius:110,coef:R(3.0,r),delay:.5,dur:0,tick:0,el:'fire',count:12,spread:330,stag:.1,st:{burn:[4,.4]},col:'#ff6a2a',shake:6,meteor:true})},
  ],
  necro: [
    {id:'n_darts',n:'Poison Darts',icon:'🎯',lvl:7,cd:2,mana:12,kind:'proj',d:'ปาลูกดอกพิษ 3 ลูก',
      p:r=>({n:3,spread:.35,speed:850,coef:R(1.1,r),r:6,pierce:0,life:.7,el:'poison',st:{poison:[5,.5]},col:'#9be85a'})},
    {id:'n_wither',n:'Wither',icon:'🥀',lvl:9,cd:10,mana:20,kind:'zone',d:'พื้นที่เหี่ยวเฉา ศัตรูรับดาเมจเพิ่มและติดพิษ',
      p:r=>({at:'cursor',range:520,radius:135,coef:R(.4,r),delay:.2,dur:4,tick:.4,el:'shadow',st:{vuln:[1.2,1.2+.03*r],poison:[3,.3]},col:'#8a5aa0'})},
    {id:'n_chain',n:'Soul Chain',icon:'🔗',lvl:11,cd:3,mana:14,kind:'chain',d:'โซ่วิญญาณกระโดด 4 ครั้ง ติดพิษ',
      p:r=>({jumps:4+(r>=4?2:0),range:230,start:480,coef:R(1.2,r),el:'shadow',st:{poison:[3,.3]},col:'#c58bff'})},
    {id:'n_cage',n:'Bone Prison',icon:'🏛️',lvl:13,cd:11,mana:22,kind:'zone',d:'กรงกระดูกขังศัตรูไว้ ชะงักและชะลอ',
      p:r=>({at:'cursor',range:500,radius:150,coef:R(.5,r),delay:.3,dur:3,tick:.5,el:'phys',st:{stun:[.6],chill:[1.5]},col:'#efe6ff'})},
    {id:'n_army',n:'Army of the Dead',icon:'⚰️',lvl:16,cd:18,mana:34,kind:'summon',d:'เรียกโครงกระดูกนักรบ 4 ตัวพร้อมกัน',
      p:r=>({type:'skel',n:4,dur:14,coef:R(.9,r),el:'shadow',cap:8})},
    {id:'n_souls',n:'Plague of Souls',icon:'👻',lvl:22,cd:8,mana:26,kind:'proj',d:'วิญญาณ 6 ดวงพุ่งออกรอบตัวแล้วตามเป้า ติดพิษ',
      p:r=>({n:6,spread:TAU,speed:290,coef:R(1.1,r),r:9,pierce:0,life:2,el:'poison',homing:3,st:{poison:[4,.4]},col:'#a8ff90'})},
    {id:'n_lich',n:'Lich Form',icon:'🧊',lvl:36,cd:28,mana:30,kind:'buff',d:'ร่างลิช โล่หนา ดาเมจสูง ฟื้นมานาและคูลดาวน์เร็ว',
      p:r=>({dur:10,n:'Lich Form',col:'#9fd0ff',shield:.45,mods:{dmgPct:30+5*r,manaRegen:8,cdr:18}})},
    {id:'n_dnova',n:'Death Nova',icon:'💠',lvl:40,cd:8,mana:30,kind:'nova',d:'คลื่นความตาย 3 ระลอก ติดพิษ',
      p:r=>({radius:260,coef:R(1.3,r),el:'shadow',waves:3,st:{poison:[4,.4]},shake:5,col:'#b070ff'})},
    {id:'n_req',n:'Requiem',icon:'🎼',lvl:45,cd:26,mana:50,kind:'zone',d:'บทสวดมรณะรอบตัว ดาเมจต่อเนื่อง ระเบิดศพ และฟื้น HP',
      p:r=>({at:'self',range:0,radius:360,coef:R(1.0,r),delay:.2,dur:5,tick:.5,el:'shadow',corpse:R(.5,r),heal:.01,st:{vuln:[1,1.2]},col:'#7a3aaa',shake:3})},
  ],
  paladin: [
    {id:'p_judge',n:'Judgment',icon:'⚖️',lvl:7,cd:5,mana:16,kind:'zone',d:'ตัดสินโทษที่เคอร์เซอร์ ดาเมจสูง สตัน',
      p:r=>({at:'cursor',range:560,radius:112,coef:R(3.0,r),delay:.4,dur:0,tick:0,el:'holy',st:{stun:[.8]},col:'#fff3b0',beam:true})},
    {id:'p_flash',n:'Flash of Light',icon:'💛',lvl:9,cd:10,mana:20,kind:'buff',d:'แสงรักษา ฟื้น HP ทันที',
      p:r=>({dur:1,n:'Flash of Light',col:'#ffe9a0',heal:.2+.03*r,mods:{}})},
    {id:'p_zeal',n:'Zeal',icon:'⚡',lvl:11,cd:5,mana:18,kind:'arc',d:'ฟันรัว 4 ครั้งติดด้วยแสง',
      p:r=>({range:92,arc:2.3,coef:R(.9,r),el:'holy',hits:4,knock:10})},
    {id:'p_rfury',n:'Righteous Fury',icon:'🔥',lvl:13,cd:18,mana:22,kind:'buff',d:'โทสะศักดิ์สิทธิ์ เร่งโจมตี ดาเมจ และดูดเลือด',
      p:r=>({dur:10,n:'Righteous Fury',col:'#ffcf5a',mods:{aspd:20+4*r,dmgPct:20+5*r,ls:4+r}})},
    {id:'p_blind',n:'Blinding Light',icon:'💡',lvl:16,cd:11,mana:20,kind:'nova',d:'แสงวาบทำให้ศัตรูตาบอดและชะงัก',
      p:r=>({radius:245,coef:R(.7,r),el:'holy',st:{blind:[4],stun:[.6]},col:'#ffffff'})},
    {id:'p_hamm',n:'Divine Hammers',icon:'🔨',lvl:22,cd:8,mana:28,kind:'proj',d:'ค้อนศักดิ์สิทธิ์ 8 เล่มพุ่งรอบทิศ ทะลุ สตัน',
      p:r=>({n:8,spread:TAU,speed:380,coef:R(1.3,r),r:14,pierce:99,life:.9,el:'holy',st:{stun:[.5]},col:'#ffe9a0',shape:'hammer'})},
    {id:'p_solar',n:'Solar Flare',icon:'🌞',lvl:36,cd:12,mana:34,kind:'nova',d:'แสงอาทิตย์ระเบิด 3 ระลอก ฟื้น HP คุณ',
      p:r=>({radius:255,coef:R(1.4,r),el:'holy',waves:3,selfHeal:.03,shake:5,col:'#fff0a0'})},
    {id:'p_cruc',n:'Crusader Charge',icon:'🐎',lvl:40,cd:9,mana:20,kind:'dash',d:'พุ่งชนไกล สตันนาน ได้เกราะชั่วคราว',
      p:r=>({dist:520,coef:R(2.5,r),radius:72,el:'holy',st:{stun:[1.0]},inv:.65,buff:{dur:4,n:'Crusader',col:'#ffe08a',mods:{dr:20+3*r}},col:'#ffe9a0'})},
    {id:'p_ascend',n:'Ascension',icon:'👼',lvl:45,cd:40,mana:50,kind:'buff',d:'เหนือมนุษย์: ดาเมจ เกราะ ฟื้นเลือด ลดคูลดาวน์ พร้อมฮีลทันที',
      p:r=>({dur:10,n:'Ascension',col:'#fff7c0',heal:.3,mods:{dmgPct:40+6*r,dr:25,regen:8,cdr:20}})},
  ],
  assassin: [
    {id:'a_back',n:'Backstab',icon:'🔪',lvl:7,cd:4,mana:12,kind:'arc',d:'แทงเดี่ยวหนัก คริติคอลสูงมาก เลือดไหล',
      p:r=>({range:68,arc:1.2,coef:R(3.2,r),el:'phys',crit:40,st:{bleed:[4,.6]},knock:0})},
    {id:'a_cal',n:'Caltrops',icon:'📌',lvl:9,cd:10,mana:14,kind:'zone',d:'โปรยเหล็กแหลมรอบตัว ศัตรูช้าและเลือดไหล',
      p:r=>({at:'self',range:0,radius:135,coef:R(.4,r),delay:.1,dur:5,tick:.4,el:'phys',st:{chill:[1.2],bleed:[3,.3]},col:'#a0a0b0'})},
    {id:'a_env',n:'Envenom',icon:'🐍',lvl:11,cd:16,mana:16,kind:'buff',d:'ทาพิษอาวุธ เพิ่มดาเมจ ความเร็วโจมตีและคริ',
      p:r=>({dur:10,n:'Envenom',col:'#8be04a',mods:{dmgPct:20+4*r,aspd:15,crit:8}})},
    {id:'a_rico',n:'Ricochet Blades',icon:'⛓️',lvl:13,cd:3,mana:14,kind:'chain',d:'มีดกระเด้ง 5 เป้าหมาย เลือดไหล',
      p:r=>({jumps:5+(r>=4?2:0),range:245,start:480,coef:R(1.0,r),el:'phys',st:{bleed:[3,.35]},col:'#dff'})},
    {id:'a_vanish',n:'Vanish',icon:'🫥',lvl:16,cd:18,mana:20,kind:'buff',d:'หายตัว อมตะชั่วครู่ เดินเร็ว คริเพิ่ม',
      p:r=>({dur:1.5+.2*r,n:'Vanish',col:'#7affd8',inv:true,mods:{move:30,crit:25}})},
    {id:'a_whirl',n:'Whirling Daggers',icon:'🌀',lvl:22,cd:8,mana:22,kind:'proj',d:'ปามีดวนรอบตัว 10 เล่ม บูมเมอแรงกลับมา',
      p:r=>({n:10,spread:TAU,speed:520,coef:R(.9,r),r:7,pierce:99,life:1.1,el:'phys',ret:true,col:'#cfeee8'})},
    {id:'a_rain',n:'Execution Rain',icon:'🗡️',lvl:36,cd:14,mana:30,kind:'strikes',d:'ดาบเงาตกใส่ศัตรูใกล้ตัวสูงสุด 8 ตัว',
      p:r=>({n:8,range:490,coef:R(2.5,r),radius:62,el:'shadow',col:'#ff5a8a'})},
    {id:'a_leap',n:'Shadow Leap',icon:'🦇',lvl:40,cd:7,mana:16,kind:'dash',d:'กระโดดข้ามสนาม ลงพื้นเลือดไหล อมตะระหว่างกระโดด',
      p:r=>({dist:410,coef:0,radius:40,el:'shadow',inv:.55,col:'#7affd8',land:{radius:125,coef:R(2.6,r),el:'shadow',st:{bleed:[4,.5]},col:'#7affd8'}})},
    {id:'a_cuts',n:'Thousand Cuts',icon:'💫',lvl:45,cd:24,mana:36,kind:'spin',d:'หมุนฟันรัวสุดๆ 3 วินาที คริติคอลสูง',
      p:r=>({dur:3,tick:.08,radius:105,coef:R(.45,r),el:'phys',crit:25,col:'#e8fff8'})},
  ],
};
for (const [cid, list] of Object.entries(EXTRA_SKILLS2)) { CLASSES[cid].skills.push(...list); CLASSES[cid].skills.sort((a, b) => a.lvl - b.lvl); }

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


/* item sets (legendary-tier, green) — bonuses by equipped piece count */
const SETS = {
  storm: {n:'Stormcaller Regalia', th:'ชุดจอมอัสนี', pieces:{helm:'Stormcaller Visor', gloves:'Stormcaller Grips', ring:'Stormcaller Band', amulet:'Stormcaller Eye'},
    bonus:{2:{t:'+20% ดาเมจสายฟ้า · +10% ความเร็วโจมตี', s:{e_lightning:20, aspd:10}},
           3:{t:'+30% ดาเมจคริติคอล · โจมตีโดน 20% ปล่อย Chain Lightning', s:{critDmg:30}, leg:['chainOnHit']},
           4:{t:'+15% ดาเมจ · คริติคอลสร้างการระเบิด · ลดคูลดาวน์ 10%', s:{dmgPct:15, cdr:10}, leg:['critBurst']}}},
  warden: {n:'Warden’s Bulwark', th:'ชุดผู้พิทักษ์', pieces:{helm:'Warden Greathelm', chest:'Warden Bulwark', gloves:'Warden Gauntlets', boots:'Warden Greaves'},
    bonus:{2:{t:'+20% HP สูงสุด · +60 เกราะ', s:{lifePct:20, armor:60}},
           3:{t:'ลดดาเมจ 8% · สะท้อนดาเมจใส่ผู้โจมตี', s:{dr:8}, leg:['thorns']},
           4:{t:'+25% HP · ฟื้น HP 6/วิ · 20% ของดาเมจหักจากมานา', s:{lifePct:25, regen:6}, leg:['manaShield']}}},
  reaper: {n:'Reaper’s Harvest', th:'ชุดเก็บเกี่ยววิญญาณ', pieces:{weapon:'Reaper Scythe', chest:'Reaper Shroud', ring:'Reaper Signet', amulet:'Reaper Locket'},
    bonus:{2:{t:'+20% ดาเมจ · +2% ดูดเลือด', s:{dmgPct:20, ls:2}},
           3:{t:'ฆ่าศัตรูลดคูลดาวน์ทุกสกิล 0.4 วิ · +10% โอกาสคริ', s:{crit:10}, leg:['killCdr']},
           4:{t:'ศัตรูที่ตายระเบิด · +25% ดาเมจ · +15% พื้นที่สกิล', s:{dmgPct:25, area:15}, leg:['killExplode']}}},
};
const SET_COL = '#4cff8a';

/* elemental reactions — status + element combos */
const REACTIONS = {
  shatter:   {n:'SHATTER',      col:'#aee9ff', d:'ศัตรูที่ถูกชะลอ/แช่แข็ง โดนดาเมจกายภาพ → ดาเมจ ×1.5 แล้วน้ำแข็งแตก'},
  superc:    {n:'SUPERCONDUCT', col:'#fff08a', d:'ศัตรูที่ถูกชะลอ โดนสายฟ้า → ดาเมจ ×1.35 และสายฟ้ากระโดดต่อ 2 ตัว'},
  steam:     {n:'STEAM BLAST',  col:'#e8f4ff', d:'ศัตรูที่กำลังไหม้ โดนน้ำแข็ง → ดาเมจ ×1.25 ระเบิดไอน้ำรอบตัว'},
  toxic:     {n:'TOXIC FLARE',  col:'#c8ff5a', d:'พิษ + ไฟ (หรือไหม้ + พิษ) → ระเบิดกลุ่มควันพิษ แพร่พิษใส่ศัตรูรอบๆ'},
  decay:     {n:'NECROTIC DECAY',col:'#b070ff', d:'ศัตรูที่ติดพิษ โดนเงามืด → ดาเมจ ×1.3 และพิษแพร่ไปยังศัตรูใกล้ๆ'},
  hemo:      {n:'HEMORRHAGE',   col:'#ff5a7a', d:'ศัตรูที่เลือดไหล โดนเงามืด/สายฟ้า → ดาเมจเลือดที่เหลือระเบิดออกทันที'},
  judge:     {n:'JUDGMENT',     col:'#ffe9a0', d:'ศัตรูที่สตัน โดนแสงศักดิ์สิทธิ์ → ดาเมจ ×1.5 และฟื้น HP คุณ 2%'},
  stagger:   {n:'STAGGER',      col:'#ffb070', d:'ศัตรูที่สตัน โดนกายภาพ → ดาเมจ ×1.25'},
};


/* ===== skill-defining legendaries: each rewrites how one skill behaves ===== */
const SKMOD = {}, MODS_BY = {};
function defMod(id, skill, names, slots, d, fn, cd) {
  LEG[id] = {d, slots, names, skill}; SKMOD[id] = {skill, fn, cd: cd || 1};
  (MODS_BY[skill] = MODS_BY[skill] || []).push(id);
}
// Vanguard
defMod('mod_whirl','w_whirl',['Cyclone Heart','Gale Core'],['chest','amulet','ring','gloves'],'Whirlwind: หมุนนานขึ้น 70% รัศมีกว้างขึ้น 45%',q=>{q.dur*=1.7;q.radius*=1.45;});
defMod('mod_slam','w_slam',['Tremor Seed','Fault Maul'],['weapon','gloves','ring','amulet'],'Ground Slam: คลื่นกระแทก 4 ระลอก คูลดาวน์ -20%',q=>{q.waves=4;q.coef*=.5;},.8);
defMod('mod_charge','w_charge',['Ram of Ages','Bulwark Sigil'],['helm','chest','boots','amulet'],'Shield Rush: พุ่งไกลขึ้น 60% ชนกว้างขึ้น และรีเซ็ตคูลดาวน์ทุกครั้งที่ฆ่าได้',q=>{q.dist*=1.6;q.radius*=1.7;q.resetOnKill=true;q.coef*=1.3;});
defMod('mod_spear','w_spear',['Gungnir Echo','Fan of Lances'],['weapon','gloves','ring','amulet'],'Spear Throw: ขว้างหอก 5 เล่มเป็นรูปพัด คูลดาวน์ -20%',q=>{q.n=5;q.spread=.6;q.coef*=.55;},.8);
defMod('mod_axes','w_axes',['Axes of Return','Whirling Boon'],['weapon','ring','amulet','gloves'],'Axes: ขว้างขวานวนรอบตัว 360° จำนวน 8 เล่ม คูลดาวน์ -30%',q=>{q.n=8;q.spread=TAU;q.coef*=.85;},.7);
// Ranger
defMod('mod_multi','r_multi',['Quiver of Hundreds','Hailstring'],['weapon','gloves','ring','amulet'],'Multishot: ยิงเพิ่ม 6 ดอก กว้างขึ้นและทะลุเพิ่ม 1',q=>{q.n+=6;q.spread*=1.5;q.pierce+=1;q.coef*=.65;});
defMod('mod_explo','r_explo',['Cluster Core','Mother of Embers'],['weapon','ring','amulet','helm'],'Explosive Arrow: แตกเป็นเศษระเบิด 6 ลูก ระเบิดกว้างขึ้น 40%',q=>{q.split=6;q.aoe*=1.4;});
defMod('mod_snipe','r_snipe',['Phantom Round','Long Silence'],['weapon','gloves','ring','helm'],'Snipe: คูลดาวน์ -60% และคริติคอลเพิ่ม 30%',q=>{q.crit=(q.crit||0)+30;q.coef*=.85;},.4);
defMod('mod_rain','r_rain',['Monsoon Quiver','Skyfall Sleeve'],['helm','chest','amulet','ring'],'Arrow Rain: โปรย 3 จุดพร้อมกัน',q=>{q.count=3;q.spread=260;q.coef*=.85;});
defMod('mod_wolf','r_wolf',['Packleader Fang','Moonhowl'],['amulet','ring','helm','chest'],'Call Wolves: +2 ตัว เรียกได้สูงสุดเพิ่ม 3 อยู่นานขึ้น 30%',q=>{q.n+=2;q.cap+=3;q.dur*=1.3;});
// Arcanist
defMod('mod_fire','m_fire',['Ashen Core','Pyre Seed'],['weapon','ring','amulet','gloves'],'Fireball: แตกเป็น 5 ลูกไฟ ระเบิดกว้างขึ้น 30% คูลดาวน์ -15%',q=>{q.split=5;q.aoe*=1.3;},.85);
defMod('mod_chain','m_chain',['Storm Coil','Tesla Knot'],['gloves','ring','amulet','weapon'],'Chain Lightning: กระโดดเพิ่ม 6 ครั้ง ไกลขึ้น 40%',q=>{q.jumps+=6;q.range*=1.4;});
defMod('mod_meteor','m_meteor',['Twin Comet','Skybreaker Ring'],['helm','ring','amulet','weapon'],'Meteor: ตก 3 ลูกพร้อมกัน',q=>{q.count=3;q.spread=170;q.coef*=.7;});
defMod('mod_blink','m_blink',['Phase Anchor','Rift Walker Boots'],['boots','amulet','ring','helm'],'Blink: ระเบิดกว้างขึ้น 80% แรงขึ้น 30% คูลดาวน์ -40%',q=>{q.radius*=1.8;q.coef*=1.3;},.6);
defMod('mod_orb','m_orb',['Orb of Echoes','Resonant Sphere'],['weapon','amulet','ring','chest'],'Energy Orb: ปล่อยพัลส์ถี่ขึ้น 2 เท่า กว้างขึ้น อยู่นานขึ้น',q=>{q.pulse.every*=.55;q.pulse.radius*=1.3;q.life*=1.4;});
// Necromancer
defMod('mod_skel','n_skel',['Bone Choir','Marrow Crown'],['helm','chest','amulet','ring'],'Raise Skeletons: +3 ตัว เรียกสูงสุดเพิ่ม 6 อยู่นานขึ้น 50%',q=>{q.n+=3;q.cap+=6;q.dur*=1.5;});
defMod('mod_nspear','n_spear',['Soulpiercer','Triple Wail'],['weapon','gloves','ring','amulet'],'Bone Spear: พุ่งเป็น 3 เส้น คูลดาวน์ -20%',q=>{q.n=3;q.spread=.5;q.coef*=.7;},.8);
defMod('mod_golem','n_golem',['Heart of Clay','Colossus Core'],['chest','amulet','ring','helm'],'Golem: เรียกได้ 2 ตัว แรงขึ้น 30% คูลดาวน์ -50%',q=>{q.cap=2;q.coef*=1.3;q.dur*=1.5;},.5);
defMod('mod_wither','n_wither',['Rot Crown','Blight Thorn'],['helm','ring','amulet','weapon'],'Wither: กว้างขึ้น 60% อยู่นานขึ้น 60% แรงขึ้น 30%',q=>{q.radius*=1.6;q.dur*=1.6;q.coef*=1.3;});
defMod('mod_dnova','n_dnova',['Plaguebearer','Wailing Censer'],['chest','gloves','amulet','ring'],'Death Nova: ปล่อย 6 ระลอก กว้างขึ้น 20%',q=>{q.waves=6;q.radius*=1.2;q.coef*=.7;});
// Templar
defMod('mod_smite','p_smite',['Heaven’s Gavel','Trinity Rod'],['weapon','gloves','ring','amulet'],'Smite: ฟาดแสง 3 จุดพร้อมกัน',q=>{q.count=3;q.spread=130;q.coef*=.7;});
defMod('mod_hammer','p_hammer',['Hammers of Faith','Orbit of Judgement'],['weapon','amulet','ring','chest'],'Holy Hammers: +3 ค้อน กว้างขึ้น อยู่นานขึ้น 40%',q=>{q.n+=3;q.spread*=1.4;q.life*=1.4;});
defMod('mod_zeal','p_zeal',['Zealot’s Oath','Frenzied Brand'],['weapon','gloves','ring','amulet'],'Zeal: ฟันเพิ่มอีก 4 ครั้งติด คูลดาวน์ -20%',q=>{q.hits+=4;q.coef*=.75;},.8);
defMod('mod_cons','p_cons',['Hallowed Ground','Sanctum Stone'],['chest','boots','amulet','helm'],'Consecration: กว้างขึ้น 70% อยู่นานขึ้น 80% ฮีลเพิ่ม 2 เท่า',q=>{q.radius*=1.7;q.dur*=1.8;q.heal=(q.heal||0)*2;});
defMod('mod_cruc','p_cruc',['Crusader’s Chariot','Dawnbreaker Spurs'],['boots','helm','chest','amulet'],'Crusader Charge: พุ่งไกลขึ้น 50% แรงขึ้น 50% คูลดาวน์ -40%',q=>{q.dist*=1.5;q.coef*=1.5;},.6);
// Shadowblade
defMod('mod_back','a_back',['Throat Slitter','Quietus Edge'],['weapon','gloves','ring','amulet'],'Backstab: คริติคอลเพิ่ม 100% แรงขึ้น 15% คูลดาวน์ -40%',q=>{q.crit+=100;q.coef*=1.15;q.range*=1.3;},.6);
defMod('mod_shuri','a_shuri',['Storm of Stars','Nova Kunai'],['weapon','gloves','ring','amulet'],'Shuriken: +4 ดาว ทะลุเพิ่ม 2 คูลดาวน์ -20%',q=>{q.n+=4;q.spread*=1.4;q.pierce+=2;q.coef*=.7;},.8);
defMod('mod_awhirl','a_whirl',['Blade Vortex','Cyclone Wire'],['weapon','ring','amulet','gloves'],'Whirling Daggers: ปาสองระลอก 14 เล่ม',q=>{q.waves=2;q.wi=.3;q.n=14;q.coef*=.6;});
defMod('mod_cuts','a_cuts',['Eternal Flurry','Thousand Mirrors'],['chest','helm','amulet','ring'],'Thousand Cuts: หมุนนานขึ้น 50% กว้างขึ้น 30% คูลดาวน์ -15%',q=>{q.dur*=1.5;q.radius*=1.3;},.85);
defMod('mod_aplague','a_plague',['Venomancer’s Heart','Miasma Flask'],['helm','chest','amulet','ring'],'Plague Cloud: กว้างขึ้น 50% นานขึ้น 60% พิษถี่ขึ้น',q=>{q.radius*=1.5;q.dur*=1.6;q.tick*=.7;});

/* shrines (random buffs), rift mutators, paragon */
const SHRINES = {
  power:   {n:'ศาลเจ้าพลัง',     col:'#ff8a50', buff:{n:'Shrine of Power',   dur:60, col:'#ff8a50', mods:{dmgPct:40}}},
  haste:   {n:'ศาลเจ้าความเร็ว', col:'#6fe0ff', buff:{n:'Shrine of Haste',   dur:60, col:'#6fe0ff', mods:{aspd:30, move:25, cdr:10}}},
  ward:    {n:'ศาลเจ้าผู้พิทักษ์',col:'#ffe14d', buff:{n:'Shrine of Ward',    dur:60, col:'#ffe14d', mods:{dr:25, regen:8}}},
  fortune: {n:'ศาลเจ้าโชค',      col:'#9bff7a', buff:{n:'Shrine of Fortune', dur:90, col:'#9bff7a', mods:{mf:100, gf:60}}},
};
const MUTS = {
  swift:    {n:'Swift',       icon:'💨', d:'ศัตรูเร็วขึ้น 30%'},
  brutal:   {n:'Brutal',      icon:'🗡️', d:'ศัตรูตีแรง ×1.6 แต่ HP ลด 25%'},
  swarm:    {n:'Swarm',       icon:'🐜', d:'ศัตรูมากขึ้น 60% แต่ HP ลด 35%'},
  drought:  {n:'Drought',     icon:'🕳️', d:'ฟื้นมานาช้าลง 80%'},
  elite:    {n:'Elite Guard', icon:'👑', d:'ฝูงมีอีลีทบ่อยขึ้นมาก'},
  volatile: {n:'Volatile',    icon:'💥', d:'ศัตรู 35% ระเบิดเมื่อตาย'},
  meteor:   {n:'Falling Sky', icon:'☄️', d:'อุกกาบาตตกรอบตัวคุณทุก 3 วินาที'},
};
const PSTATS = [
  {id:'dmg',  n:'ดาเมจ',          icon:'⚔️', per:'+1% ดาเมจ'},
  {id:'life', n:'HP',             icon:'❤️', per:'+1.5% HP สูงสุด'},
  {id:'crit', n:'ดาเมจคริติคอล',  icon:'🎯', per:'+2% ดาเมจคริติคอล'},
  {id:'armor',n:'เกราะ',          icon:'🛡️', per:'+8 เกราะ'},
  {id:'mf',   n:'MF',             icon:'🍀', per:'+2% โอกาสไอเทมดรอป'},
  {id:'area', n:'พื้นที่สกิล',    icon:'🔆', per:'+0.5% พื้นที่ (สูงสุด 30 แต้ม)', cap:30},
  {id:'cdr',  n:'ลดคูลดาวน์',     icon:'⏳', per:'+0.25% (สูงสุด 20 แต้ม)', cap:20},
  {id:'move', n:'ความเร็วเดิน',   icon:'👟', per:'+0.5% (สูงสุด 20 แต้ม)', cap:20},
];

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
