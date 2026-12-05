# CHANGELOG — ARapart Tenant Portal

## v1.4.0 (2026-12-05)
เข้าสู่ระบบด้วย LINE (LIFF) เป็นทางเลือกคู่กับ เลขห้อง+เบอร์ · เจ้าของเปิด/ปิดได้จากระบบ ARapart เดิม (v7.107)
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `apps-script/Code.gs` | `doGet(e)` ฝังสถานะปุ่ม LINE/ผลเข้าสู่ระบบ (`_boot`) · `_lineCfg()` อ่านชีต \"ตั้งค่า\" (ปิดเป็นค่าเริ่มต้น) · `_lineVerify()` ตรวจ ID token กับ LINE (ใช้ได้ครั้งเดียว) · `_lineLogin()` / `_lineBind()` (action `lineBind`) · แยก `_authRoomPhone()` ออกจาก `_login()` (ล็อก/นับผิดชุดเดิม) · ชีตใหม่ \"ตั้งค่า\" และ \"ผูกไลน์\" (`setup()` สร้างให้) · ตรวจเบอร์ด้วย HMAC — เบอร์เปลี่ยน = ผูกเดิมใช้ไม่ได้ · จำกัด 3 บัญชี LINE ต่อห้อง |
| `apps-script/Index.html` | ปุ่ม \"เข้าสู่ระบบด้วย LINE\" (ซ่อนจนกว่าเจ้าของเปิด) · หน้า \"ผูกบัญชี LINE กับห้อง\" · ฝัง `window.__BOOT` |
| `apps-script/App.html` | จัดการ `__BOOT` (เข้าเลย / ไปหน้าผูก / แสดงข้อผิดพลาด) · ฟอร์มผูกบัญชี |
| `apps-script/Style.html` | สไตล์ปุ่ม LINE สีเขียว + ตัวคั่น \"หรือ\" |
| `docs/index.html` | หน้าครอบเป็น LIFF endpoint: เมื่อมี `?lid=` โหลด LIFF SDK → ล็อกอิน → ส่ง ID token ให้ Apps Script (`?lt=`) · ไม่มี `?lid=` = เปิดเว็บปกติ |
| `README.md`, `VERSION`, `CHANGELOG.md` | อัปเดตเป็น 1.4.0 |

**อัปเกรดจาก v1.3.0:** วางโค้ด → รัน `setup()` (อนุญาตสิทธิ์ใหม่) → New version → อัปโหลด `docs/*` · ถ้ายังไม่ตั้งค่า LINE ในระบบเดิม เว็บหน้าตาเหมือน v1.3.0 ทุกอย่าง

## v1.3.0 (2026-12-05)
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `apps-script/Code.gs` | เพิ่ม action `appoint` / `cancelAppoint` · ชีตใหม่ "นัดชำระ" (`SH_APT`) · `_appointDates()` กำหนดวันที่นัดได้เฉพาะวันที่ 1–5 (ตรวจซ้ำฝั่งเซิร์ฟเวอร์) · บิลที่ส่งกลับมี `appointment` · `setup()` ใส่ dropdown สถานะชีตนัดชำระ · อีเมลแจ้งเจ้าของ |
| `apps-script/App.html` | ปุ่ม "📅 นัดชำระ" ใต้ปุ่มแจ้งระบบ · bottom sheet เลือกวัน 1–5 (แตะเลือก) + ช่องรายละเอียด/โน้ต · แสดงสถานะนัด/ปุ่มยกเลิกนัด · แสดงเหตุผลเมื่อเจ้าของปฏิเสธนัด |
| `apps-script/Style.html` | สไตล์ปุ่มนัดชำระ · กล่องสถานะนัด · textarea |
| `README.md`, `VERSION`, `CHANGELOG.md` | อัปเดตเป็น 1.3.0 |

## v1.2.1 (2026-12-04)
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `apps-script/Style.html` | การ์ดยอดคงเหลือเป็นพื้นสีเต็ม (เขียวอมฟ้า / แดงเมื่อเลยกำหนด / เขียวเมื่อไม่ค้าง) ตัวเลขใหญ่ขึ้น ต่างจากการ์ดบิล |
| `apps-script/App.html` | ตัดป้าย "รอชำระ" ออกจากการ์ดยอดคงเหลือ (ยังคงป้าย "เลยกำหนด" เมื่อมี) |
| `apps-script/Code.gs`, `README.md`, `VERSION`, `CHANGELOG.md` | อัปเดตเลขเวอร์ชันเป็น 1.2.1 |

## v1.2.0 (2026-12-04)
| ไฟล์ | สิ่งที่ทำ |
|---|---|
| `docs/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `favicon-32.png` (ใหม่) | ไอคอนอักษร "ar" ขาวบนพื้นเขียวอมฟ้า |
| `docs/manifest.webmanifest` (ใหม่) | ชื่อแอป "ARapart", เปิดแบบเต็มจอ (standalone) |
| `docs/index.html` | ใส่ลิงก์ไอคอน/manifest/meta สำหรับเพิ่มลงหน้าจอหลัก |
| `README.md`, `CHANGELOG.md`, `VERSION` | อัปเดต |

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
