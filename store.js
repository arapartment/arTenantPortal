/* ARapart Tenant Portal — store.js (v1.97.40)
 * เก็บรูปใบเสร็จไว้ในเครื่อง (IndexedDB ของหน้าครอบ) เพื่อเปิด/พิมพ์ตอนออฟไลน์ผ่าน offline.html
 * หน้าเว็บด้านใน (Apps Script) ส่งรูปมาทาง postMessage หลังเปิดใบเสร็จ · ออกจากระบบเอง = ล้างทั้งหมด
 * เก็บสูงสุด 60 ใบ · 60 วัน · เฉพาะรูป PNG ไม่เกิน 2 MB
 */
window.RcStore = (function () {
  var DB = 'arapart-offline', ST = 'rcpts', MAX = 60, TTL = 60 * 86400000;
  function open() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no-idb')); return; }
      var q = indexedDB.open(DB, 1);
      q.onupgradeneeded = function () { q.result.createObjectStore(ST, { keyPath: 'no' }); };
      q.onsuccess = function () { res(q.result); };
      q.onerror = function () { rej(q.error); };
    });
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ST, mode), out = fn(t.objectStore(ST));
        t.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : out); };
        t.onerror = t.onabort = function () { db.close(); rej(t.error); };
      });
    });
  }
  function all() {
    return tx('readonly', function (st) { return st.getAll(); }).then(function (a) {
      var now = Date.now();
      return (a || []).filter(function (x) { return x && now - x.saved < TTL; }).sort(function (a, b) { return b.saved - a.saved; });
    });
  }
  function put(d) {
    var b = d && d.blob, no = String(d && d.no || '');
    if (!(b instanceof Blob) || b.type !== 'image/png' || b.size > 2097152 || !/^(REC|TMP|PAR)-[\w-]{1,40}$/.test(no)) return Promise.resolve(false);
    var rec = { no: no, room: String(d.room || '').slice(0, 10), month: String(d.month || '').slice(0, 30), tenant: String(d.tenant || '').slice(0, 60), net: Number(d.net) || 0, at: String(d.at || '').slice(0, 25), saved: Date.now(), blob: b };
    return tx('readwrite', function (st) { st.put(rec); }).then(prune).then(function () { return true; });
  }
  function prune() {
    return all().then(function (a) {
      var drop = a.slice(MAX);
      if (!drop.length) return;
      return tx('readwrite', function (st) { drop.forEach(function (x) { st.delete(x.no); }); });
    }).catch(function () {});
  }
  function del(no) { return tx('readwrite', function (st) { st.delete(String(no)); }); }
  function clear() { return tx('readwrite', function (st) { st.clear(); }); }
  return { all: all, put: put, del: del, clear: clear };
})();
