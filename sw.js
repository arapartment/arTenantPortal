/* ARapart Tenant Portal — sw.js (v1.97.37)
 * ตัวช่วยของหน้าครอบ (GitHub Pages): ทำให้ติดตั้งลงหน้าจอหลักได้เสถียร + ไอคอน/หน้าครอบโหลดเร็วขึ้น
 * [v1.40.0] แคช offline.html + store.js ไว้ด้วย → เน็ตหลุดก็เปิดหน้า "ใบเสร็จในเครื่อง" แล้วพิมพ์ใบเสร็จที่เก็บไว้ได้
 * ไม่แตะคำขอไปยัง Apps Script / LINE / Google เลย (เฉพาะไฟล์ของ origin นี้) และไม่แคช config.js (เก็บ APP_URL)
 */
const V = 'arapart-shell-1.97.37';
const SLOW_MS = 3500;   // [v1.93.0] เครือข่ายช้าเกินนี้ → เปิดหน้าครอบจากแคชก่อน (ถ้ามีแคช) · ไม่มีแคช = รอเครือข่ายตามเดิม
const SHELL = ['index.html', 'offline.html', 'store.js', 'printer.js', 'printer.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png'];

// หน้าครอบ: เครือข่ายก่อน · ถ้าเครือข่ายตอบช้าเกิน SLOW_MS และมีแคช → ใช้แคชทันที (ตัวหน้าครอบแค่เปิด iframe ของเว็บหลัก) · ออฟไลน์ใช้ที่แคช
function shellFirst(r, key) {
  const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(key, cp)); } return res; });
  const cached = caches.match(key);
  const fallback = () => cached.then(hit => hit || Promise.reject(new Error('no-cache')));
  const slow = new Promise(res => setTimeout(res, SLOW_MS)).then(() => cached).then(hit => hit || new Promise(() => {}));
  return Promise.race([net.catch(fallback), slow]);
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.indexOf('arapart-shell-') === 0 && k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;       // ข้ามทุกอย่างที่ไม่ใช่ไฟล์ของหน้าครอบ
  if (/\/config\.js$/.test(u.pathname)) return;        // APP_URL ต้องสดเสมอ
  if (r.mode === 'navigate') {                         // หน้าครอบ: เครือข่ายก่อน · ออฟไลน์ใช้ที่แคช (แยกคีย์ index / offline ไม่ให้ทับกัน)
    const key = /\/offline\.html$/.test(u.pathname) ? 'offline.html' : /\/printer\.html$/.test(u.pathname) ? 'printer.html' : 'index.html';
    e.respondWith(shellFirst(r, key));
    return;
  }
  if (/\/store\.js$/.test(u.pathname)) {               // store.js: เครือข่ายก่อน (อัปเดตทัน) · ออฟไลน์ใช้ที่แคช
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put('store.js', cp)); } return res; }).catch(() => caches.match('store.js')));
    return;
  }
  if (/\/printer\.js$/.test(u.pathname)) {             // printer.js: เครือข่ายก่อน · ออฟไลน์ใช้ที่แคช
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put('printer.js', cp)); } return res; }).catch(() => caches.match('printer.js')));
    return;
  }
  if (/\.(png|webmanifest)$/.test(u.pathname)) {       // ไอคอน/manifest: แคชก่อน
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; })));
  }
});
