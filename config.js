// ตั้งค่าเว็บผู้เช่า — แก้เฉพาะไฟล์นี้หลัง Deploy Apps Script เป็น Web app
window.PORTAL_CONFIG = {
  // วาง URL ของ Web app (ลงท้ายด้วย /exec) ที่ได้จากการ Deploy
  API_URL: 'https://script.google.com/macros/s/AKfycbzasnR-namEidczwGNIdBOYM9vMMmFPc4LLKkuNRRKQGAunsFazffaVtOizExMr5hwoJA/exec',
  APARTMENT_NAME: 'ARapart',
  CONTACT_TEXT: 'หากข้อมูลไม่ถูกต้อง กรุณาติดต่อเจ้าของหอพัก',
};
