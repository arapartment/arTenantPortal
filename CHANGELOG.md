# CHANGELOG — ARapart Tenant Portal

## v1.0.0 (2026-12-04) — เวอร์ชันแรก
ไฟล์ทั้งหมดเป็นไฟล์ใหม่ (ไม่แตะโปรเจกต์ ARapart เดิม v7.103)

| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `apps-script/Code.gs` | Backend แยกโปรเจกต์: login (เลขห้อง+เบอร์), ดึงบิล/สถานะชำระ (อ่านอย่างเดียว), คำขอเปลี่ยนเบอร์ (รอยืนยัน), `setup()` / `checkConfig()` |
| `apps-script/appsscript.json` | Manifest (Web app, Asia/Bangkok) |
| `docs/index.html` | หน้าเว็บผู้เช่า (login / บิล / ข้อมูลของฉัน) |
| `docs/style.css` | สไตล์ มือถือเป็นหลัก รองรับโหมดมืด |
| `docs/app.js` | ตรรกะหน้าเว็บ |
| `docs/config.js` | ตั้งค่า `API_URL` (แก้ไฟล์นี้ไฟล์เดียวหลัง deploy) |
| `.github/workflows/pages.yml` | Deploy `docs/` ขึ้น GitHub Pages อัตโนมัติเมื่อ push |
| `README.md`, `CHANGELOG.md`, `VERSION`, `.gitignore` | เอกสาร/เวอร์ชัน |
