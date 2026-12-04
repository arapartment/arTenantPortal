# CHANGELOG — ARapart Tenant Portal

## v1.1.0 (2026-12-04)
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `apps-script/Code.gs` | ย้าย API เข้า Apps Script: เสิร์ฟหน้าเว็บด้วย `doGet` (HtmlService) + `portalApi()` ผ่าน `google.script.run` · **ลบ `doPost`** · เพิ่ม "ลืมรหัสผ่าน" (`_forgot`, ใช้คิวเดียวกับเปลี่ยนเบอร์ + คอลัมน์ "ที่มา") · เพิ่ม "แจ้งระบบ" (`_report` / `_cancelReport`, ชีต "แจ้งการชำระเงิน") · เพิ่มการยืนยันบิลรายเดือน (ชีต "ยืนยันบิล", `_confirmedMonths`, `confirmAllMonths()`) · `RECEIVERS` / `APARTMENT_NAME` |
| `apps-script/Index.html` (ใหม่) | หน้าเว็บ: แท็บ "เปลี่ยนเบอร์โทร", ประกาศ 3 ภาษา (ไทย/EN/မြန်မာ), หน้าลืมรหัสผ่าน |
| `apps-script/Style.html` (ใหม่) | สไตล์ (ย้ายจาก docs/style.css) + ประกาศ, ปุ่มแจ้งระบบ, bottom sheet, กันเลือกข้อความ/พิมพ์ |
| `apps-script/App.html` (ใหม่) | ตรรกะหน้าเว็บ (ย้ายจาก docs/app.js) + ฟอร์มแจ้งระบบ + ป้องกันคัดลอก/แคปหน้าจอ + ลายน้ำเลขห้อง |
| `docs/index.html` | เหลือแค่หน้าครอบ (iframe) ไปที่ Apps Script |
| `docs/config.js` | `API_URL` → `APP_URL` (ลิงก์หน้าเว็บ ไม่ใช่ API) |
| `docs/app.js`, `docs/style.css` | **ลบ** (ย้ายเข้า Apps Script) |
| `README.md`, `CHANGELOG.md`, `VERSION` | อัปเดต |

## v1.0.0 (2026-12-04) — เวอร์ชันแรก
Backend แยกโปรเจกต์ + หน้าเว็บ GitHub Pages (login / บิล / ข้อมูลของฉัน / ขอเปลี่ยนเบอร์)
