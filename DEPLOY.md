# เปิดเซิร์ฟเวอร์ออนไลน์ (Cloudflare Workers)

เกมออนไลน์ = Worker ตัวเดียวที่เสิร์ฟหน้าเกม + API บัญชี/เซฟ + ห้อง WebSocket ต่อแมพ (Durable Objects)

## ครั้งแรก
```bash
cd server
npm install
npx wrangler login
npx wrangler secret put SESSION_SECRET   # ใส่ข้อความสุ่มยาว ๆ เก็บเป็นความลับ
npm run deploy                           # จะพิมพ์ URL https://riftbound.<subdomain>.workers.dev
```
ทดสอบในเครื่องก่อนได้: `npm run dev` (ใช้ `server/.dev.vars` เป็นรหัสลับจำลอง ไม่ถูก commit)

## ดีพลอยอัตโนมัติ (GitHub Actions)
ตั้ง secrets ใน repo: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SESSION_SECRET` — workflow อยู่ที่ `.github/workflows/deploy.yml` (ทำงานเมื่อ push เข้า `main`)

## โดเมนของตัวเอง
เพิ่มใน `server/wrangler.toml`:
```toml
routes = [{ pattern = "play.example.com", custom_domain = true }]
```
(โดเมนต้องใช้ DNS ของ Cloudflare)

## ความปลอดภัย / ข้อจำกัด
- รหัสผ่านเก็บเป็น PBKDF2-SHA256 + salt, โทเคนเซ็นด้วย HMAC (อายุ 7 วัน), ล็อกอินผิด 5 ครั้งโดนล็อก 1 นาที
- เซิร์ฟเวอร์ตรวจเซฟทุกครั้ง (`server/src/validate.js`): เลเวล/ทอง/ชั้น/สกิล/ไอเทมต้องสมเหตุสมผลและโตไม่เร็วเกินเวลาจริง
- **ไม่ใช่กันโกงเต็มรูปแบบ**: การต่อสู้คำนวณในเบราว์เซอร์ ผู้เล่นที่แก้โค้ดยังโกงได้ในขอบเขตที่เซิร์ฟเวอร์ยอม (เช่น ไอเทม ilvl ไม่เกิน 54+, ทองโตตามเพดาน)
- มอนสเตอร์และของดรอปยังคำนวณฝั่งผู้เล่นแต่ละคน (เห็นผู้เล่นอื่นกับแชทร่วมกัน แต่ไม่ได้ตีมอนสเตอร์ตัวเดียวกัน)
- ห้องละไม่เกิน 60 คน; โควตาแพ็กเกจฟรีของ Cloudflare จำกัด ดูหน้าราคาล่าสุดก่อนเปิดคนจำนวนมาก
