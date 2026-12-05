# RIFTBOUND — Concept

**แนวเกม:** ARPG มุมมองจากด้านบน เล่นบนเว็บ (HTML5 Canvas, ไม่ต้องติดตั้ง) — เปิด `index.html` ได้เลย

## Core loop
ลงรอยแยก (Rift) → กวาดศัตรูเป็นฝูง → ดรอปไอเทม → จัดบิลด์ → ผ่านชั้นต่อไป → **บอสทุก 5 ชั้น** → ได้ legendary → แรงขึ้นเพื่อลงลึกกว่าเดิม
เกมเป็นแบบ endless: ศัตรูโตแบบทวีคูณ (HP ×1.17/ชั้น) ส่วนของโตแบบเส้นตรง จึงต้องจัดบิลด์ให้คมเพื่อไปต่อ

## 6 คลาส (รออัพเดทเพิ่ม)
| คลาส | สไตล์ | จุดเด่น |
|---|---|---|
| Vanguard | ประชิด/ทนทาน | Whirlwind, Slam สตัน, ดูดเลือด |
| Ranger | ระยะไกล | Multishot, พิษ, กับดักแช่แข็ง, Barrage |
| Arcanist | ระเบิดธาตุ | Fireball, Frost Nova, Chain Lightning, Meteor, Blink |
| Necromancer | มินเนียน | โครงกระดูก, Corpse Explosion, สาป, Golem |
| Templar | แสง/ฮีล | Smite, Consecrate, Divine Shield, Wrath of Heaven |
| Shadowblade | คริติคอล/พิษ | Shadow Step, Fan of Knives, Death Mark, Shadow Dance |

แต่ละคลาส: โจมตีปกติ 1 + **สกิลแอคทีฟ 25** (ใส่ Hotbar 10 ช่อง: เมาส์ขวา, Q, E, R, 1–6) + พาสซีฟ 7 — **แต้มมีจำกัด (1/เลเวล)** ต้องเลือกว่าจะอัพสกิลไหน

## ระบบบิลด์
- **ไอเทม 4 ระดับ:** ธรรมดา / เวทมนตร์ / หายาก / ตำนาน (มีพลังพิเศษ 13 แบบ เช่น +1 กระสุน, ระเบิดศัตรูที่ตาย, ใช้สกิลฟรี, สะท้อนดาเมจ)
- **Affix 25+ ชนิด:** ดาเมจธาตุ, Crit, ลดคูลดาวน์, พื้นที่สกิล, ดูดเลือด, +ระดับสกิลทั้งหมด, MF/Gold find ฯลฯ
- **รีโรล affix** ด้วยทอง (ราคาเพิ่มทุกครั้ง) = gold sink + crafting
- **ศัตรูชั้นหัวกะทิ:** Swift / Vampiric / Volatile / Shielded / Frenzied ดรอปของดีกว่า
- Respec ได้ด้วยทอง, เดินทางไปฟาร์มชั้นเช็คพอยต์ที่เคยถึงได้

## บอส (วนซ้ำทุก 15 ชั้น โตตามชั้น)
1. **Gorrak, the Bone Tyrant** (ชั้น 5) — กระแทกพื้น+กระดูกกระจาย, พุ่งชน, เรียกลูกสมุน, ขั้น 3 กระแทกซ้อน
2. **Vessa, the Ember Queen** (ชั้น 10) — กระสุนก้นหอย, ฝนอุกกาบาต, วงแหวนกระสุนมีช่องว่าง, เรียก imp
3. **The Hollow King** (ชั้น 15) — วาร์ปแล้วยิงวง, ลำแสงหมุน, ลูกพลังตามติด, เรียก hexer

ทุกบอสมี 3 ขั้น (66% / 33% HP), มีวงแดงเตือนก่อนโจมตี ใช้ Space กลิ้งหลบได้ — ดรอป legendary การันตี 1 ชิ้น

## 5 โซน
Ashen Crypt → Ember Depths → Frozen Hollow → Rotwood → Void Spire (วนซ้ำ)

## ระบบเพิ่มเติม (อัพเดทล่าสุด)
- **แต้มสกิล:** 1 แต้ม/เลเวลถึง Lv.20 แล้ว 2 แต้ม/เลเวล (รวม 79 แต้มที่ Lv.50) + 1 แต้มโบนัสเมื่อพิชิตบอสแต่ละชั้นครั้งแรก
- **ปฏิกิริยาธาตุ (Synergy):** สถานะ + ธาตุ ให้โบนัสพิเศษ — SHATTER, SUPERCONDUCT, STEAM BLAST, TOXIC FLARE, NECROTIC DECAY, HEMORRHAGE, JUDGMENT, STAGGER (คูลดาวน์ 0.45 วิต่อศัตรู ไม่ต่อเนื่องกันเอง) ดูรายละเอียดในหน้าสกิล
- **Torment T1–T10:** ศัตรู HP ×1.35/ขั้น ดาเมจ ×1.2/ขั้น แลกกับ XP/ทอง/MF/ilvl ของดรอปที่ดีขึ้น ปลดล็อกโดยพิชิตบอสชั้น 10+ ที่ความยากสูงสุดที่ปลดแล้ว
- **Rift:** ด่านจับเวลา 4 นาที ศัตรูหนาแน่น แล้วล่าบอสผู้พิทักษ์ ได้ Legendary 2 ชิ้น ความยากเพิ่มขั้นละ 2 ชั้น
- **ไอเทมเซ็ต (สีเขียว):** 3 เซ็ต × 4 ชิ้น (Stormcaller, Warden, Reaper) โบนัส 2/3/4 ชิ้น ดรอปแทน Legendary ~40%
- **พรีเซ็ต Hotbar:** บันทึก 3 บิลด์ สลับระหว่างเล่นด้วยปุ่ม 7/8/9
- **ดนตรีโปรซีเดอรัล:** สร้างจาก WebAudio แยกตามโซน + เพลงบอส เข้มข้นขึ้นตามจำนวนศัตรูที่ไล่ตาม
- **โหมดสัมผัส:** จอยซ้ายเดิน จอยขวาเล็ง+โจมตี ปุ่มสกิลแตะได้ เล็งอัตโนมัติไปศัตรูใกล้สุด
- **เหตุการณ์ในด่าน:** ศาลเจ้า 4 แบบ (บัฟ 60–90 วิ), หีบสาป (เปิดแล้วศัตรูซุ่มโจมตี ฆ่าหมดได้ของดี), Treasure Imp (วิ่งหนี ฆ่าได้ทอง+ไอเทมเยอะ)
- **ตัวปรับ Rift (mutators) 7 แบบ:** สุ่มตามวัน (ทุกคนเหมือนกัน) Rift สูงขึ้นมีหลายตัวปรับ ได้ของเพิ่ม
- **Paragon:** หลัง Lv.50 เลเวลต่อเนื่องไม่มีเพดาน ได้แต้มใส่ 8 สเตตัส
- **ไอเทม Legendary ปรับสกิล 30 ชิ้น:** ชิ้นละหนึ่งสกิล เปลี่ยนวิธีทำงาน (เช่น Fireball แตกเป็น 5 ลูก) ดรอปเฉพาะของคลาสตัวเอง และมีโอกาสสูงกว่า Legendary ทั่วไป 2 เท่า
- **บาลานซ์:** `js/balance.js` ตารางตัวคูณดาเมจต่อสกิล สร้างจาก `tools/bench.js` + `tools/balgen.js` (วัด DPS แต่ละสกิลบนหุ่น 10 ตัว/ตัวเดียว)

## แมพฟาร์ม 25 แมพ + บังเกอร์ (`js/maps.js`, `js/world.js`)
- **บังเกอร์ (Safe Zone):** จุดเริ่ม/จุดเกิดใหม่ ไม่มีศัตรู ฟื้นเร็ว มีแท่น 6 จุด (ประตูมิติ, ผู้รักษา, ช่างตีเหล็ก=กระเป๋า, ครูฝึก=สกิล, ศูนย์ท้าทาย=Rift/Torment, ดันเจียนวนลง) และหุ่นซ้อมวัด DPS
- **25 แมพ 4 ภูมิภาค (ธีมถ้ำทั้งหมด):** Ashen Crypts 1–7 · Ember Depths 8–13 (ลาวา) · Frozen Hollows 14–19 (น้ำ/คริสตัล) · Sporewood Grottos 20–25 (เห็ด/หนอง) ขนาด 140×105 ถึง 200×150 ช่อง (ช่องละ 36px)
- **6 โครงสร้างแมพ:** ถ้ำ (cellular automata) · ทุ่งโล่งกระจายบล็อกซากปรักหักพัง · แนวเศษกำแพง · แม่น้ำ+สะพาน · เกาะกลางทะเลสาบ · ลานบอส — ทุกแมพใช้ seed คงที่ (หน้าตาเหมือนเดิมทุกครั้ง) แต่เป็น procedural ไม่ใช่วาดมือ
- **ระบบชั้น (chunk):** วาดพื้นเฉพาะ chunk ที่อยู่ในจอ (14×14 ช่อง) แล้ว cache แบบ LRU; ศัตรูไกลเกิน ~1500px ไม่อัพเดท; มอนสเตอร์หาทางอ้อมกำแพงด้วย flow field
- **ฟาร์มแบบ Ragnarok:** มอนสเตอร์เป็นกลุ่มกระจายทั้งแมพ (60–150 กลุ่ม) ตายแล้วเกิดใหม่ใน 35–60 วิ (เมื่อผู้เล่นอยู่ห่าง) · ศาลเจ้า/หีบสาปรีเซ็ตเอง · Treasure Imp โผล่เป็นช่วงๆ
- **บอสประจำแมพ:** แมพ 7, 13, 19, 25 (นอนหลับจนผู้เล่นเข้าใกล้, เกิดใหม่ 5 นาที, แมพ 25 = Hollow King ร่างจริง HP ×1.5)
- **เลเวลแมพ:** 1, 3, 5 … 47, 50 ใช้สูตรดรอป/ศัตรูเดียวกับชั้นเดิม; เดินทางฟรี (ปุ่ม V หรือแท่นในบังเกอร์), แผนที่เต็ม (ปุ่ม N)

## ไอเดียอัพเดทต่อไป
คลาสใหม่ · เสียง/ดนตรีจริง · เซ็ตไอเทม · Rift Modifiers (ความยากเลือกได้) · บอสเพิ่ม · มือถือ (จอยสติ๊กเสมือน) · leaderboard

## Shared world (online maps)

Every map is a shared room (max 60 players). One connected player — the **host**, chosen by the server — runs the normal monster AI;
everyone else mirrors those monsters ("puppets") and reports their hits to the host through the server. Details:

- The server relays, filters per player by distance (interest management), caches monster descriptions and keeps the last full snapshot.
- Host leaves / dies / goes silent (hidden tab, freeze) → the server hands the world to the longest-connected living player, who restores the snapshot.
- Every nearby player gets their own XP and their own loot roll for a kill (no loot stealing). Boss first-kill bonus is per character.
- Enemy shots, telegraphs, blasts and boss beams are mirrored; damage to a player is decided by the host and sent to that player.
- Torment for guests follows the host (capped by their own unlocked tier). Cursed chests spawn their ambush on the host.
- Floors / Rift / the hub dummy stay single-player.
- Limits: this is NOT full server-side anti-cheat — the host's browser decides monster state, so a modified host could cheat inside that room;
  saved characters are still validated by the server (see server/src/validate.js).

- Other players' skills are replayed as damage-free visuals (`netGhost`: arcs, rings, harmless projectiles, ghost minions that follow their owner).
