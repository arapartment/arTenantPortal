/* ARapart Tenant Portal — printer.js (v1.67.3)
 * พิมพ์ใบเสร็จตรงเข้าเครื่องพิมพ์ความร้อนพกพา (ESC/POS) จาก Chrome บน Android — ไม่ต้องลงแอปเสริม
 * การเชื่อมต่อ: บลูทูธ (Web Serial/RFCOMM · จับคู่ก่อน) · บลูทูธ BLE (Web Bluetooth) · สาย USB (WebUSB + OTG)
 * ส่งใบเสร็จเป็นรูปภาพ (GS v 0) → ภาษาไทย/พม่าไม่เพี้ยน ไม่ขึ้นกับฟอนต์ในเครื่องพิมพ์
 */
window.RcPrinter = (function () {
  var KEY = 'arapart_printer2';
  var BLE_SERVICES = [0xae30, 0xaf30, 0x18f0, 0xff00, 0xffe0, 0xfee7, 0xff80,
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];
  var DEF_NAME = 'PHMK58X-5B13';
  var V5X_NAME = 'MXW-W5';   // [v1.145.0] โปรโตคอล V5X (ไม่ใช่ ESC/POS)
  var port = null, bleDev = null, usbDev = null, picking = null;

  function has(m) { return m === 'serial' ? !!navigator.serial : m === 'ble' ? !!navigator.bluetooth : m === 'usb' && !!navigator.usb; }
  function prefs() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    if (!has(p.mode)) p.mode = has('ble') ? 'ble' : 'serial';
    if (p.width !== 384 && p.width !== 576) p.width = 384;
    if (typeof p.name !== 'string') p.name = DEF_NAME;
    p.shift = Number(p.shift); if (!isFinite(p.shift)) p.shift = 0;      // [v1.93.4] เลื่อนภาพใบเสร็จซ้าย/ขวา (จุด · 8 จุด ≈ 1 มม.) · [v1.95.2] ค่าเริ่มต้น 0 = ตรงกลาง (+8 เดิมทำให้ขอบซ้ายห่างกว่าขวา ~2 มม. ตามรูปที่วัดจากใบเสร็จจริง) · ปรับได้ขั้นละ 0.5 มม. ในหน้าตั้งค่า
    p.shift = Math.max(-16, Math.min(16, Math.round(p.shift)));
    return p;
  }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------- รูป → คำสั่ง ESC/POS ----------
  function toBytes(cv) {
    var w = cv.width, h = cv.height, bw = w / 8;
    var px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    var out = [new Uint8Array([0x1b, 0x40])];
    // [v1.67.0] แถวว่างติดกัน ≥16 จุด ส่งเป็นคำสั่งเลื่อนกระดาษ (ESC J) แทนรูปเปล่า → ข้อมูลน้อยลงมาก
    var rows = new Uint8Array(bw * h), ink = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4;
      if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 160) { rows[y * bw + (x >> 3)] |= 0x80 >> (x & 7); ink[y] = 1; }
    }
    // [v1.93.3] คืนวิธีส่งแบบ v1.65.0 (รุ่นที่พิมพ์ได้): ไม่ใช้ ESC J · ส่งรูปเป็นแถบละ 128 แถวต่อเนื่อง · ท้ายใบเลื่อนกระดาษด้วย ESC d 4
    for (var y0 = 0; y0 < h; y0 += 128) {
      var n = Math.min(128, h - y0), band = new Uint8Array(8 + bw * n);
      band.set([0x1d, 0x76, 0x30, 0, bw & 255, bw >> 8, n & 255, n >> 8]);
      band.set(rows.subarray(y0 * bw, (y0 + n) * bw), 8);
      out.push(band);
    }
    out.push(new Uint8Array([0x1b, 0x64, 4]));      // ดันกระดาษให้พ้นคมฉีก
    var len = out.reduce(function (s, a) { return s + a.length; }, 0), all = new Uint8Array(len), o = 0;
    out.forEach(function (a) { all.set(a, o); o += a.length; });
    return all;
  }
  function canvas(w, h) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000';
    return cv;
  }
  function fromBlob(blob, width, shift) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        var cv = canvas(width, Math.round(im.height * width / im.width));
        cv.getContext('2d').drawImage(im, shift || 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); res(cv);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('อ่านรูปเอกสารไม่ได้')); };
      im.src = url;
    });
  }
  function textPage(width) {          // [v1.84.0] หน้าทดสอบสั้น ๆ: ข้อความ "ทดสอบการพิมพ์"
    var cv = canvas(width, 110), c = cv.getContext('2d');
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 44px sans-serif';
    c.fillText('ทดสอบการพิมพ์', width / 2, 55);
    return cv;
  }
  function testPage(width) {
    var cv = canvas(width, 220), c = cv.getContext('2d');
    c.textAlign = 'center'; c.font = '700 32px sans-serif';
    c.fillText('ทดสอบพิมพ์ ARapart', width / 2, 50);
    c.font = '24px sans-serif';
    c.fillText('ขนาดกระดาษ ' + (width === 576 ? '80' : '58') + ' มม.', width / 2, 95);
    c.fillText('ต้องเห็นกรอบครบทั้งซ้ายและขวา', width / 2, 135);
    c.lineWidth = 4; c.strokeRect(2, 2, width - 4, 216);
    return cv;
  }

  // ---------- การเชื่อมต่อ (คืนฟังก์ชันส่งข้อมูล) — เลือกเครื่องครั้งแรกครั้งเดียว ----------
  function serial() {
    return (port ? Promise.resolve(port) : navigator.serial.getPorts().then(function (a) {
      return a.length === 1 ? a[0] : navigator.serial.requestPort();
    })).then(function (p) {
      port = p;
      return p.open({ baudRate: 115200 }).then(function () {
        return function (data, j) {
          var wr = p.writable.getWriter(), i = 0;
          j.wr = wr;
          function next() {
            step(j, i, data.length);
            if (i >= data.length) return Promise.resolve();
            var part = data.subarray(i, i += 1024);
            return wr.write(part).then(next);
          }
          // รอให้ข้อมูลออกจากมือถือครบก่อนปิดพอร์ต
          return next().then(function () { j.note('รอเครื่องพิมพ์พิมพ์ให้เสร็จ…'); return nap(j, 800 + data.length / 20); })
            .then(function () { return wr.close(); }).then(function () { return p.close(); })
            .catch(function (e) { try { wr.releaseLock(); } catch (x) {} return p.close().catch(function () {}).then(function () { throw e; }); });
        };
      });
    });
  }
  // เลือกเครื่อง: ใช้ที่จำไว้ → ที่เคยอนุญาต → ให้เลือก (กรองตามชื่อ เหลือเครื่องเดียว)
  function pickBle() {
    if (bleDev) return Promise.resolve(bleDev);
    if (picking) return picking;
    var name = prefs().name.trim();
    var ask = function () {
      return navigator.bluetooth.requestDevice(name ? { filters: [name, DEF_NAME, V5X_NAME].filter(function (n, i, a) { return a.indexOf(n) === i; }).map(function (n) { return { name: n }; }), optionalServices: BLE_SERVICES } : { acceptAllDevices: true, optionalServices: BLE_SERVICES });
    };
    var p = name && navigator.bluetooth.getDevices ? navigator.bluetooth.getDevices().then(function (a) { return a.filter(function (d) { return d.name === name; })[0] || ask(); }) : ask();
    picking = p.then(function (d) { picking = null; bleDev = d; var q = prefs(); if (name && d.name && d.name !== q.name) { q.name = d.name; save(q); } tell(); return d; }, function (e) { picking = null; throw e; });
    return picking;
  }
  function limit(p, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error('ต่อเครื่องพิมพ์ไม่ได้ — ตรวจว่าเปิดเครื่องอยู่และอยู่ใกล้')); }, ms);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  // ---------- [v1.145.0] เครื่องพิมพ์ V5X (MXW-W5): คำสั่งที่ ae01 · ตอบกลับที่ ae02 · ภาพที่ ae03 ----------
  function v5xRows(cv) {      // 48 ไบต์ต่อแถว บิตต่ำ = จุดซ้าย · ต่อท้ายแถวว่าง 80 แถวให้พ้นคมฉีก · อย่างน้อย 90 แถว
    var w = cv.width, h = cv.height, n = Math.max(90, h + 80), rows = new Uint8Array(48 * n);
    var px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    for (var y = 0; y < h; y++) for (var x = 0; x < w && x < 384; x++) {
      var i = (y * w + x) * 4;
      if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 160) rows[y * 48 + (x >> 3)] |= 1 << (x & 7);
    }
    return rows;
  }
  function v5x(ctl, note, data) {
    var waiting = {};
    function crc8(a) { return a.reduce(function (c, b) { c ^= b; for (var i = 0; i < 8; i++) c = c & 128 ? ((c << 1) ^ 7) & 255 : (c << 1) & 255; return c; }, 0); }
    function cmd(id, p) { return ctl.writeValueWithoutResponse(new Uint8Array([0x22, 0x21, id, 0, p.length, 0].concat(p, crc8(p), 0xff))); }
    function reply(id, ms) {
      return new Promise(function (res) {
        var t = setTimeout(function () { res(null); }, ms);
        waiting[id] = function (b) { clearTimeout(t); res(b); };
      });
    }
    function ask(id, p) { var r = reply(id, 4000); return cmd(id, p).then(function () { return r; }); }
    function send(rows, j) {
      var n = rows.length / 48, y = 0, done;
      function next() {
        step(j, y, n);
        if (y >= n) return Promise.resolve();
        var part = rows.slice(y * 48, ++y * 48);
        return data.writeValueWithoutResponse(part).then(function () { return wait(15); }).then(next);
      }
      return ask(0xa1, [0]).then(function (r) {
        if (!r) throw new Error('เครื่องพิมพ์ไม่ตอบ — ปิดแล้วเปิดเครื่องพิมพ์ใหม่');
        if (r[12]) throw new Error('เครื่องพิมพ์แจ้งข้อผิดพลาด ' + r[13] + ' — ตรวจกระดาษและฝาเครื่อง');
        return cmd(0xa2, [0x5d]);
      }).then(function () { return wait(50); })
        .then(function () { return ask(0xa9, [n & 255, n >> 8, 0x30, 0]); })
        .then(function (r) { if (!r || r[6] !== 0) throw new Error('เครื่องพิมพ์ไม่รับงานพิมพ์'); return next(); })
        .then(function () { done = reply(0xaa, 15000 + n * 20); return cmd(0xad, [0]); })
        .then(function () { return done; })
        .then(function (r) { if (!r) throw new Error('ไม่ได้รับสัญญาณพิมพ์เสร็จ — ตรวจใบที่ออกมา'); bleDev.gatt.disconnect(); });
    }
    send.encode = v5xRows; send.width = 384;
    note.addEventListener('characteristicvaluechanged', function (e) {
      var v = e.target.value, b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      if (b[0] === 0x22 && b[1] === 0x21 && waiting[b[2]]) waiting[b[2]](b);
    });
    return note.startNotifications().then(function () { return send; });
  }
  function ble() {
    return pickBle()
      .then(function (d) { return limit(d.gatt.connect(), 15000); })
      .then(function (g) {
        return g.getPrimaryServices().catch(function () { throw new Error('เครื่องที่เลือกไม่รองรับการพิมพ์ทาง BLE — ตรวจว่าเลือกถูกเครื่อง หรือลองแบบจับคู่'); });
      })
      .then(function (list) { return Promise.all(list.map(function (s) { return s.getCharacteristics(); })); })
      .then(function (groups) {
        var all = [].concat.apply([], groups);
        var by = function (x) { return all.filter(function (c) { return String(c.uuid).indexOf('0000' + x + '-') === 0; })[0]; };
        if (by('ae01') && by('ae02') && by('ae03')) return v5x(by('ae01'), by('ae02'), by('ae03'));
        var ch = all.filter(function (c) { return c.properties.write; })[0] ||
                 all.filter(function (c) { return c.properties.writeWithoutResponse; })[0];
        if (!ch) throw new Error('เครื่องนี้ไม่รับข้อมูลทาง BLE — เปลี่ยนเป็น "บลูทูธ (จับคู่แล้ว)"');
        return function (data, j) {
          var i = 0, ack = ch.properties.write, size = 100;   // [v1.93.3] กลับเป็นชิ้นละ 100 ไบต์เหมือน v1.65.0 (v1.67.0 ใช้ 180 → ชิ้นใหญ่อาจถูกทิ้งเมื่อ MTU เล็ก)
          function next() {
            step(j, i, data.length);
            if (i >= data.length) return wait(500).then(function () { bleDev.gatt.disconnect(); });
            var from = i, part = data.slice(i, i += size);
            return ack ? ch.writeValueWithResponse(part).then(next, function (e) { if (from === 0 && size > 100) { size = 100; i = 0; return next(); } throw e; })
                       : ch.writeValueWithoutResponse(part).then(function () { return wait(20); }).then(next);
          }
          return next();
        };
      });
  }
  function usb() {
    return (usbDev ? Promise.resolve(usbDev) : navigator.usb.getDevices().then(function (a) {
      return a[0] || navigator.usb.requestDevice({ filters: [{ classCode: 7 }] });
    })).then(function (d) {
      usbDev = d;
      return d.open().then(function () { return d.configuration ? null : d.selectConfiguration(1); }).then(function () {
        var intf, ep;
        d.configuration.interfaces.forEach(function (f) {
          f.alternate.endpoints.forEach(function (e) {
            if (!ep && f.alternate.interfaceClass === 7 && e.direction === 'out') { intf = f.interfaceNumber; ep = e.endpointNumber; }
          });
        });
        if (ep === undefined) throw new Error('ไม่พบช่องพิมพ์ทาง USB');
        return d.claimInterface(intf).then(function () {
          return function (data, j) {      // [v1.95.0] ส่งทีละ 4096 ไบต์ (ข้อมูลเหมือนเดิมทุกไบต์) เพื่อรายงาน % และหยุดได้กลางทาง
            var i = 0;
            function next() {
              step(j, i, data.length);
              if (i >= data.length) return d.close();
              var part = data.slice(i, i += 4096);
              return d.transferOut(ep, part).then(next);
            }
            return next();
          };
        });
      });
    });
  }

  // ---------- [v1.95.0] หน้าจอ "กำลังพิมพ์... N%" ทับทั้งหน้า + ปุ่มหยุดพิมพ์ ----------
  function noop() {}
  function cancelled() { var e = new Error('หยุดพิมพ์แล้ว'); e.name = 'Cancelled'; return e; }
  function step(j, i, n) { if (j.stop) throw cancelled(); j.tick(n ? i / n : 1); }      // เรียกก่อนส่งแต่ละชิ้น: ผู้ใช้กดหยุด → ออกทันที · ไม่งั้นรายงาน %
  function nap(j, ms) {                                                                  // รอแบบปลุกได้ (กดหยุดแล้วไม่ต้องรอจนครบเวลา)
    return new Promise(function (res) { var t = setTimeout(res, ms); j.wake = function () { clearTimeout(t); res(); }; });
  }
  function overlay(j) {
    var el = document.createElement('div'), last = Date.now(), pct = -1, timer;
    el.setAttribute('role', 'alertdialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;color:#fff;text-align:center;font:700 24px/1.4 system-ui,sans-serif;touch-action:none;user-select:none';
    el.innerHTML = '<div class="pt"></div>' +
      '<div style="width:80%;max-width:320px;height:10px;border-radius:5px;background:rgba(255,255,255,.25);overflow:hidden"><i class="pb" style="display:block;height:100%;width:0;background:#2dd4bf;transition:width .2s"></i></div>' +
      '<div class="pw" hidden style="font:500 16px/1.5 system-ui,sans-serif;color:#fde68a;max-width:320px"></div>' +
      '<button type="button" class="px" style="margin-top:8px;padding:14px 36px;border:0;border-radius:16px;background:#fff;color:#2F3E8F;font:700 20px system-ui,sans-serif"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M7 7h10v10H7z"/></svg>หยุดพิมพ์</button>';
    var t = el.querySelector('.pt'), bar = el.querySelector('.pb'), w = el.querySelector('.pw'), x = el.querySelector('.px');
    function alive() { last = Date.now(); w.hidden = true; }
    function note(msg) { t.textContent = msg; alive(); }
    note('กำลังเชื่อมต่อเครื่องพิมพ์…');
    x.onclick = function () { x.disabled = true; x.textContent = 'กำลังหยุด…'; j.cancel(); };
    timer = setInterval(function () {            // ไม่คืบหน้านาน → เตือนให้ตรวจเครื่อง แล้วกดหยุดได้
      if (Date.now() - last > 12000) { w.textContent = 'ช้าผิดปกติ — ตรวจว่าเครื่องพิมพ์เปิดอยู่ มีกระดาษ และแบตเตอรี่พอ · ถ้าเครื่องไม่ตอบสนองให้กด "หยุดพิมพ์"'; w.hidden = false; }
    }, 1000);
    document.body.appendChild(el); ui(true);
    return {
      note: note,
      tick: function (f) {
        var n = Math.max(0, Math.min(99, Math.floor(f * 100)));     // ค้างที่ 99% จนส่งเสร็จจริง
        if (n === pct) return;
        pct = n; bar.style.width = n + '%'; t.textContent = 'กำลังพิมพ์... ' + n + '%'; alive();
      },
      close: function () {
        clearInterval(timer); el.remove();
        if (!document.getElementById('rp') && !wz) ui(false);       // ไม่มีหน้าต่างอื่นเปิดค้างอยู่
      }
    };
  }

  var busy = false;
  function print(source) {            // source = Blob รูปใบเสร็จ · null = หน้าทดสอบ
    var p = prefs();
    if (!has(p.mode)) return Promise.reject(new Error('เบราว์เซอร์นี้พิมพ์ตรงไม่ได้ — เปิดด้วย Chrome บน Android (เวอร์ชันล่าสุด)'));
    if (busy) return Promise.reject(new Error('กำลังพิมพ์อยู่'));
    busy = true;
    var j = { stop: false, wr: null, wake: null }, send, ov;
    j.abort = function () {           // ตัดการเชื่อมต่อ → การเขียนที่ค้างอยู่ล้มเหลวทันที (กรณีเครื่องพิมพ์ไม่ตอบ)
      try { if (bleDev && bleDev.gatt && bleDev.gatt.connected) bleDev.gatt.disconnect(); } catch (x) {}
      try { if (usbDev && usbDev.opened) usbDev.close().catch(noop); } catch (x) {}
      try { if (j.wr) j.wr.abort().catch(noop); else if (p.mode === 'serial' && port) port.close().catch(noop); } catch (x) {}
    };
    var stopped = new Promise(function (res, rej) {
      j.cancel = function () { j.stop = true; if (j.wake) j.wake(); j.abort(); rej(cancelled()); };
    });
    ov = overlay(j); j.tick = ov.tick; j.note = ov.note;
    function fin() { busy = false; ov.close(); }
    var work = (p.mode === 'serial' ? serial() : p.mode === 'ble' ? ble() : usb())
      .then(function (s) { if (j.stop) { j.abort(); throw cancelled(); } send = s; ov.note('กำลังเตรียมข้อมูล…'); if (send.width) p.width = send.width; return source === 'text' ? textPage(p.width) : source ? fromBlob(source, p.width, p.shift) : testPage(p.width); })
      .then(function (cv) { if (j.stop) throw cancelled(); var bytes = (send.encode || toBytes)(cv); j.tick(0); return send(bytes, j); });
    work.catch(noop);                 // กดหยุดแล้ว งานเดิมที่ล้มทีหลังไม่ต้องรายงานซ้ำ
    return Promise.race([work, stopped])
      .then(function () { fin(); }, function (e) { fin(); port = usbDev = null; throw e; });
  }
  function forget() {                 // เปลี่ยนเครื่องพิมพ์
    var jobs = [];
    if (navigator.serial) jobs.push(navigator.serial.getPorts().then(function (a) { return Promise.all(a.map(function (x) { return x.forget ? x.forget() : null; })); }));
    if (navigator.usb) jobs.push(navigator.usb.getDevices().then(function (a) { return Promise.all(a.map(function (x) { return x.forget ? x.forget() : null; })); }));
    port = bleDev = usbDev = null; tell();
    return Promise.all(jobs).catch(function () {});
  }

  // ---------- [v1.60.0] ต่อเครื่องพิมพ์ทีละขั้น · ข้อความอยู่ล่างจอ (หน้าต่างเลือกเครื่องของ Chrome บังด้านบน) ----------
  var stateFn = null, skipped = false, wz = null, uiFn = null;
  // [v1.60.2] แจ้งเว็บด้านใน (iframe) ว่าหน้าต่างของหน้าครอบเปิด/ปิดอยู่ — โฟกัสย้ายมาหน้านี้ ระบบกันแคปของเว็บจะได้ไม่ซ่อนจอเป็นสีเข้มค้าง
  function onUi(fn) { uiFn = fn; }
  function ui(open) { if (uiFn) { try { uiFn(open); } catch (e) {} } }
  function state() { return prefs().mode !== 'ble' ? 'na' : !has('ble') ? 'na' : bleDev ? 'ready' : 'off'; }
  function tell() { if (stateFn) stateFn(state()); }
  function onState(fn) { stateFn = fn; }
  function wizard(picked, blob) {          // picked = กำลังเปิดรายการเครื่องอยู่แล้ว (จากปุ่มพิมพ์ด่วน)
    if (wz) { if (blob) wz.blob = blob; return; }
    var el = document.createElement('div'), name = prefs().name || 'เครื่องพิมพ์';
    el.setAttribute('role', 'dialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:18px/1.45 system-ui,sans-serif';
    el.innerHTML = '<div style="width:100%;max-width:420px;max-height:100%;overflow:auto;box-sizing:border-box;background:#F3F4FB;color:#25243A;border-radius:20px;padding:16px 16px calc(14px + env(safe-area-inset-bottom,0px));text-align:center">' +
      '<div class="s" style="font-size:14px;color:#666"></div><div class="h" style="font-size:23px;font-weight:800;margin:4px 0" aria-live="polite"></div><div class="d"></div>' +
      '<button type="button" class="go" style="width:100%;min-height:76px;margin-top:12px;border:0;border-bottom:4px solid #1E2963;border-radius:16px;background:#2F3E8F;color:#fff;font:700 21px system-ui,sans-serif"></button>' +
      '<button type="button" class="x" style="margin-top:8px;min-height:48px;border:0;background:none;color:#55546B;font:18px system-ui,sans-serif"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M6 6l12 12M18 6L6 18"/></svg>ข้ามไปก่อน</button></div>';
    var q = function (s) { return el.querySelector(s); };
    function step(n, h, d, btn) {
      var low = n === 2, box = el.firstChild;   // [v1.68.0] ขั้นที่ 2 กรอบสแกนของ Chrome กินครึ่งบน → ลงไปอยู่ล่างจอ
      el.style.alignItems = low ? 'flex-end' : 'center'; el.style.padding = low ? '0' : '16px';
      box.style.maxWidth = low ? 'none' : '420px'; box.style.borderRadius = low ? '20px 20px 0 0' : '20px';
      q('.s').textContent = 'ขั้นที่ ' + n + ' จาก 3'; q('.h').textContent = h; q('.d').textContent = d; q('.d').style.cssText = 'font-size:19px;line-height:2'; q('.d').innerHTML = q('.d').innerHTML.replace('\n', '<br>').replace('บลูทูธมือถือ', '<span style="white-space:nowrap"><svg viewBox="0 0 24 24" width="1.3em" height="1.3em" fill="none" stroke="#2F3E8F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-.3em;margin-right:2px"><path d="M7 7l10 10-5 5V2l5 5L7 17"/></svg>บลูทูธมือถือ</span>').replace('⏻', '<svg viewBox="0 0 24 24" width="1.3em" height="1.3em" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" role="img" aria-label="เปิด/ปิด" style="vertical-align:-.3em"><path d="M12 3v9M6.6 6.8a8 8 0 1 0 10.8 0"/></svg>');   /* [v1.71.0] ฟอนต์มือถือบางรุ่นไม่มีสัญลักษณ์ปุ่มเปิด จึงวาดเอง */ q('.go').hidden = !btn; q('.go').textContent = btn || ''; if (btn) q('.go').insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M5 12l5 5 9-10"/></svg>'); }
    function close() { el.remove(); wz = null; ui(false); }
    function connect() {
      step(2, 'แตะชื่อ ' + name, 'ในกรอบด้านบน แล้วกดปุ่ม "จับคู่"', '');
      pickBle().then(function (d) { return limit(d.gatt.connect(), 15000).then(function () { d.gatt.disconnect(); }); }).then(function () {
        step(3, 'พร้อมพิมพ์แล้ว', '', ''); q('.x').hidden = true; if (stateFn) stateFn('ok'); tell();
        var b = wz && wz.blob;
        setTimeout(function () { close(); if (b) auto(b); }, 1200);
      }, function (e) {
        if (stateFn) stateFn(e && e.name === 'NotFoundError' ? 'cancel' : 'fail');      // ผลการต่อ → เว็บด้านในส่งแจ้งเตือน
        bleDev = null; tell();
        step(1, 'ยังต่อไม่ได้', 'เปิดเครื่องพิมพ์ให้ไฟติด แล้ววางไว้ใกล้มือถือ', 'ลองอีกครั้ง');
      });
    }
    q('.go').onclick = connect;
    q('.x').onclick = function () { var b = wz && wz.blob; skipped = true; close(); if (b) dialog(b); };
    wz = { el: el, blob: blob || null };
    document.body.appendChild(el); ui(true);
    if (picked) connect(); else step(1, 'เปิดเครื่องพิมพ์', 'กดปุ่มเปิด ⏻ ที่เครื่องพิมพ์\nและเปิดบลูทูธมือถือ', 'เปิดแล้ว แตะตรงนี้');
  }
  function check() {                       // เข้าหน้าผู้ดูแล: ยังไม่ได้ต่อ → ขึ้นขั้นตอนให้เอง
    if (state() !== 'off') { tell(); return; }
    var name = prefs().name;
    var known = navigator.bluetooth.getDevices ? navigator.bluetooth.getDevices().catch(function () { return []; }) : Promise.resolve([]);
    known.then(function (a) {
      var d = a.filter(function (x) { return x.name === name; })[0]; if (d) bleDev = d;
      tell(); if (!bleDev && !skipped) wizard();
    });
  }
  function prepare() { if (prefs().mode === 'ble' && has('ble') && !bleDev) wizard(true); }
  // พิมพ์ด่วน: ไม่ต้องกดซ้ำ · ถ้าไม่สำเร็จจึงเปิดหน้าต่างพิมพ์
  function auto(blob) {
    if (wz) { wz.blob = blob; return; }                               // กำลังจับคู่อยู่ → พิมพ์ให้เองเมื่อเสร็จ
    if (state() === 'off' && !picking) { wizard(false, blob); return; }
    var n = document.createElement('div');
    n.setAttribute('role', 'status');
    n.style.cssText = 'position:fixed;z-index:99998;left:12px;right:12px;bottom:16px;padding:16px;border-radius:14px;background:#2F3E8F;color:#fff;font:700 18px system-ui,sans-serif;text-align:center';
    n.textContent = 'กำลังพิมพ์เอกสาร…';
    document.body.appendChild(n);
    print(blob).then(function () { n.textContent = 'พิมพ์แล้ว'; setTimeout(function () { n.remove(); }, 2000); },
      function (e) { n.remove(); if (e && e.name === 'Cancelled') return; dialog(blob, 'ยังพิมพ์ไม่ได้ — เปิดเครื่องพิมพ์ แล้วกด "พิมพ์ใบนี้"'); });
  }

  // [v1.84.0] ปุ่ม "ทดสอบการพิมพ์" (หน้าค้างชำระ · ต่อเครื่องแล้วเท่านั้น): พิมพ์ข้อความ "ทดสอบการพิมพ์" ออกเครื่องพิมพ์ที่ต่ออยู่
  function test() {
    if (state() !== 'ready') { wizard(false); return; }
    var n = document.createElement('div');
    n.setAttribute('role', 'status');
    n.style.cssText = 'position:fixed;z-index:99998;left:12px;right:12px;bottom:16px;padding:16px;border-radius:14px;background:#2F3E8F;color:#fff;font:700 18px system-ui,sans-serif;text-align:center';
    n.textContent = 'กำลังทดสอบการพิมพ์…';
    document.body.appendChild(n);
    print('text').then(function () { n.textContent = 'ส่งไปเครื่องพิมพ์แล้ว'; setTimeout(function () { n.remove(); }, 2000); },
      function (e) { n.style.background = '#b91c1c'; n.textContent = e && e.name === 'Cancelled' ? 'หยุดพิมพ์แล้ว' : 'พิมพ์ไม่สำเร็จ — ' + ((e && e.message) || 'ตรวจสอบเครื่องพิมพ์'); setTimeout(function () { n.remove(); }, 3500); });
  }

  // ---------- หน้าต่างพิมพ์ ----------
  var CSS = '#rp{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}' +
    '#rp>div{background:#fff;color:#111;border-radius:14px;padding:14px;width:100%;max-width:360px;max-height:100%;overflow:auto;font:15px/1.5 system-ui,sans-serif}' +
    '#rp img{display:block;max-width:100%;max-height:34vh;margin:0 auto 10px;border:1px solid #ddd}' +
    '#rp label{display:block;margin-top:8px}#rp input,#rp button,#rp select{box-sizing:border-box;width:100%;font:inherit;padding:11px;margin-top:8px;border:1px solid #bbb;border-radius:10px;background:#fff;color:#111}' +
    '#rp .go{background:#2F3E8F;border-color:#2F3E8F;color:#fff;font-weight:700;font-size:18px}' +
    '#rp .msg{min-height:1.5em;margin-top:8px;text-align:center}#rp details{margin-top:8px;font-size:15px}' +
    '#rp>div{background:#F3F4FB;color:#25243A;border-radius:20px;padding:18px;font:18px/1.5 "IBM Plex Sans Thai Looped",system-ui,sans-serif}' +
    '#rp input,#rp select{min-height:56px;border:2px solid #55546B;border-radius:14px}' +
    '#rp button{min-height:52px;border:2px solid #2F3E8F;border-radius:16px;color:#2F3E8F}' +
    '#rp .go{min-height:58px;border:0;border-bottom:4px solid #1E2963;background:#2F3E8F;color:#fff}' +
    '#rp b{font-family:Anuphan,system-ui,sans-serif}#rp .x{border:0;background:none;color:#55546B}';
  function dialog(blob, note) {
    var old = document.getElementById('rp'); if (old) old.remove();
    if (!document.getElementById('rpCss')) { var st = document.createElement('style'); st.id = 'rpCss'; st.textContent = CSS; document.head.appendChild(st); }
    var box = document.createElement('div'), p = prefs(), url = blob ? URL.createObjectURL(blob) : '';
    box.id = 'rp';
    box.innerHTML = '<div role="dialog" aria-modal="true">' + (blob ? '<img alt="เอกสาร">' : '<b>ตั้งค่าเครื่องพิมพ์</b>') +
      '<button type="button" class="go">' + '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M7 9V3h10v6M7 18H4v-7h16v7h-3M7 14h10v7H7z"/></svg>' + (blob ? 'พิมพ์ใบนี้' : 'พิมพ์ทดสอบ') + '</button><div class="msg" aria-live="polite"></div>' +
      '<details' + (blob ? '' : ' open') + '><summary>ตั้งค่าเครื่องพิมพ์ / วิธีใช้</summary>' +
      '<select class="m" aria-label="การเชื่อมต่อ"><option value="ble">บลูทูธ BLE (ไม่ต้องจับคู่) — แนะนำ</option><option value="serial">บลูทูธ (จับคู่แล้ว)</option><option value="usb">สาย USB (OTG)</option></select>' +
      '<select class="w" aria-label="ขนาดกระดาษ"><option value="384">กระดาษ 58 มม.</option><option value="576">กระดาษ 80 มม.</option></select>' +
      '<label>ภาพใบเสร็จ: เลื่อนซ้าย/ขวา<select class="sx"><option value="-16">เลื่อนซ้าย 2 มม.</option><option value="-12">เลื่อนซ้าย 1.5 มม.</option><option value="-8">เลื่อนซ้าย 1 มม.</option><option value="-4">เลื่อนซ้าย 0.5 มม.</option><option value="0">ตรงกลาง (ค่าเริ่มต้น)</option><option value="4">เลื่อนขวา 0.5 มม.</option><option value="8">เลื่อนขวา 1 มม.</option><option value="12">เลื่อนขวา 1.5 มม.</option><option value="16">เลื่อนขวา 2 มม.</option></select></label>' +
      '<label>ชื่อเครื่องพิมพ์ (BLE)<input class="n" type="text" maxlength="40" autocomplete="off"></label>' +
      '<button type="button" class="pair"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/></svg>จับคู่อัตโนมัติ</button>' +
      '<button type="button" class="t"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M7 9V3h10v6M7 18H4v-7h16v7h-3M7 14h10v7H7z"/></svg>พิมพ์ทดสอบ</button><button type="button" class="f"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/></svg>เปลี่ยนเครื่องพิมพ์</button>' +
      '<p>BLE: เปิดเครื่องพิมพ์ บลูทูธ และตำแหน่ง (Location) ของมือถือ → กดพิมพ์ → เลือกเครื่อง · แบบจับคู่แล้ว: จับคู่ในตั้งค่าบลูทูธของ Android ก่อน (รหัส 0000 หรือ 1234)</p></details>' +
      '<button type="button" class="alt" hidden></button>' +
      '<button type="button" class="x"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" style="vertical-align:-3px;margin-right:6px"><path d="M6 6l12 12M18 6L6 18"/></svg>ปิด</button></div>';
    var q = function (s) { return box.querySelector(s); }, msg = q('.msg');
    if (blob) q('img').src = url;
    q('.m').value = p.mode; q('.w').value = String(p.width); q('.sx').value = String(p.shift); q('.n').value = p.name; if (note) msg.textContent = note;
    q('.m').onchange = q('.w').onchange = q('.sx').onchange = q('.n').onchange = function () {
      if (q('.n').value.trim() !== prefs().name || q('.m').value !== prefs().mode) port = bleDev = usbDev = null;
      save({ mode: q('.m').value, width: Number(q('.w').value), shift: Number(q('.sx').value), name: q('.n').value.trim() });
    };
    q('.pair').onclick = function () {
      if (!has('ble')) { msg.textContent = 'เครื่องนี้ไม่รองรับ BLE — เปิดด้วย Chrome บน Android'; return; }
      q('.m').value = 'ble'; q('.m').onchange(); bleDev = null; msg.textContent = 'แตะชื่อเครื่องพิมพ์ แล้วกด "จับคู่"';
      pickBle().then(function (d) { msg.textContent = 'จับคู่แล้ว: ' + (d.name || 'เครื่องพิมพ์'); }, function () { msg.textContent = 'ยังไม่ได้จับคู่ — ตรวจว่าเปิดเครื่องพิมพ์ และชื่อถูกต้อง'; });
    };
    function run(src) {
      var bs = box.querySelectorAll('.go,.t');
      bs.forEach(function (b) { b.disabled = true; }); msg.textContent = 'กำลังพิมพ์…'; q('.alt').hidden = true;
      print(src).then(function () { msg.textContent = 'ส่งไปเครื่องพิมพ์แล้ว'; }, function (e) {
        if (e && e.name === 'Cancelled') { msg.textContent = 'หยุดพิมพ์แล้ว — ถ้าเครื่องพิมพ์ค้าง ให้ปิด-เปิดเครื่องพิมพ์ใหม่'; return; }
        msg.textContent = e && e.name === 'NotFoundError' ? 'ยังไม่ได้เลือกเครื่องพิมพ์' :
          e && (e.name === 'NetworkError' || e.name === 'InvalidStateError') ? 'ต่อเครื่องพิมพ์ไม่ได้ — ตรวจว่าเปิดเครื่องอยู่และอยู่ใกล้ แล้วกดอีกครั้ง' :
          (e && e.message) || 'พิมพ์ไม่สำเร็จ';
        // [v1.56.1] ต่อไม่ได้ → ปุ่มลองอีกวิธีในแตะเดียว
        var other = q('.m').value === 'ble' ? 'serial' : 'ble';
        if (has(other)) {
          var a = q('.alt'); a.hidden = false; a.textContent = other === 'ble' ? 'ลองแบบ BLE (ไม่ต้องจับคู่)' : 'ลองแบบจับคู่แล้ว'; a.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px;margin-right:6px"><path d="M5 12l5 5 9-10"/></svg>');
          a.onclick = function () { q('.m').value = other; q('.m').onchange(); run(src); };
        }
      }).then(function () { bs.forEach(function (b) { b.disabled = false; }); });
    }
    q('.go').onclick = function () { run(blob); };
    q('.t').onclick = function () { run(null); };
    q('.f').onclick = function () { forget().then(function () { msg.textContent = 'ล้างแล้ว — กดพิมพ์เพื่อเลือกเครื่องใหม่'; }); };
    q('.x').onclick = function () { if (url) URL.revokeObjectURL(url); box.remove(); ui(false); };
    document.body.appendChild(box); ui(true);
  }
  return { test: test, dialog: dialog, print: print, prepare: prepare, auto: auto, wizard: wizard, check: check, onState: onState, onUi: onUi, toBytes: toBytes };
})();
