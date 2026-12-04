/* ARapart Tenant Portal — app.js (v1.0.0)
 * หน้าเว็บนี้ "อ่านอย่างเดียว" จากระบบเดิมผ่าน Apps Script แยกโปรเจกต์
 * การขอเปลี่ยนเบอร์ = ส่งคำขอไปรอเจ้าของยืนยัน ไม่แก้ข้อมูลในระบบเดิม
 */
(function () {
  'use strict';
  var CFG = window.PORTAL_CONFIG || {};
  var VERSION = '1.0.0';
  var SKEY = 'arapart_portal_session';
  var $ = function (id) { return document.getElementById(id); };
  var state = { token: '', room: 0, tenant: '', timer: null };

  var TH_MONTHS_SHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  var STATUS_TXT = { paid: 'ชำระแล้ว', pending: 'รอชำระ', partial: 'ชำระบางส่วน', overdue: 'เลยกำหนด' };

  // ---------- ตัวช่วย ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function baht(n) { return Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(n) { return Number(n || 0).toLocaleString('th-TH'); }
  function thDate(ymd) {
    var m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return Number(m[3]) + ' ' + TH_MONTHS_SHORT[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543);
  }
  function setMsg(el, text, kind) { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  function loading(on) { $('loading').hidden = !on; }

  function api(payload) {
    return fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // text/plain = ไม่ต้อง preflight
      body: JSON.stringify(payload),
      redirect: 'follow'
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.expired) { logout(true); throw new Error(j.error); }
      return j;
    });
  }
  function call(action, extra) {
    var p = { action: action, token: state.token };
    for (var k in (extra || {})) p[k] = extra[k];
    return api(p);
  }

  // ---------- Session (เก็บใน sessionStorage = ปิดแท็บแล้วหาย) ----------
  function saveSession(j) {
    state.token = j.token; state.room = j.room; state.tenant = j.tenant || '';
    try { sessionStorage.setItem(SKEY, JSON.stringify({ t: j.token, r: j.room, n: state.tenant, exp: Date.now() + (j.expiresInMin || 120) * 60000 })); } catch (e) {}
  }
  function loadSession() {
    try {
      var s = JSON.parse(sessionStorage.getItem(SKEY) || 'null');
      if (s && s.exp > Date.now()) { state.token = s.t; state.room = s.r; state.tenant = s.n; return true; }
    } catch (e) {}
    return false;
  }
  function logout(expired) {
    try { sessionStorage.removeItem(SKEY); } catch (e) {}
    state.token = ''; clearTimeout(state.timer);
    $('viewHome').hidden = true; $('btnLogout').hidden = true; $('viewLogin').hidden = false;
    $('inPhone').value = '';
    if (expired) setMsg($('loginMsg'), 'หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่', 'err');
  }

  // ---------- Login ----------
  $('formLogin').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var room = $('inRoom').value.trim(), phone = $('inPhone').value.trim();
    setMsg($('loginMsg'), '');
    $('btnLogin').disabled = true; loading(true);
    api({ action: 'login', room: room, phone: phone }).then(function (j) {
      if (!j.ok) { setMsg($('loginMsg'), j.error || 'เข้าสู่ระบบไม่สำเร็จ', 'err'); return; }
      saveSession(j); $('inPhone').value = ''; enterHome();
    }).catch(function () { setMsg($('loginMsg'), 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่', 'err'); })
      .then(function () { $('btnLogin').disabled = false; loading(false); });
  });
  $('btnLogout').addEventListener('click', function () { logout(false); });

  // ---------- Home ----------
  function enterHome() {
    $('viewLogin').hidden = true; $('viewHome').hidden = false; $('btnLogout').hidden = false;
    $('hRoom').textContent = state.room; $('hName').textContent = state.tenant || '';
    clearTimeout(state.timer);
    state.timer = setTimeout(function () { logout(true); }, 2 * 3600 * 1000);
    showTab('bills'); loadBills(); loadProfile();
  }
  $('btnRefresh').addEventListener('click', function () { loadBills(); loadProfile(); });

  function showTab(name) {
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    $('tabBills').hidden = name !== 'bills'; $('tabProfile').hidden = name !== 'profile';
  }
  document.querySelectorAll('.tab').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });

  function loadBills() {
    loading(true);
    call('bills').then(function (j) {
      if (!j.ok) { $('billList').innerHTML = '<div class="card muted">' + esc(j.error || 'โหลดไม่สำเร็จ') + '</div>'; return; }
      renderBills(j);
    }).catch(function () {}).then(function () { loading(false); });
  }

  function renderBills(j) {
    var sum = $('summary'), list = $('billList');
    if (j.free) {
      sum.className = 'card summary'; sum.innerHTML = '<div>ห้องนี้เป็นห้องอยู่ฟรี ไม่มีรายการชำระเงิน</div>';
      list.innerHTML = ''; $('asOf').textContent = ''; return;
    }
    var s = j.summary;
    if (s.unpaidCount === 0) {
      sum.className = 'card summary good';
      sum.innerHTML = '<div><div class="muted small">สถานะการชำระเงิน</div><div class="big">✅ ไม่มียอดค้างชำระ</div></div>';
    } else {
      sum.className = 'card summary' + (s.overdueCount ? ' alert' : '');
      sum.innerHTML = '<div><div class="muted small">ยอดคงเหลือที่ต้องชำระ (' + s.unpaidCount + ' บิล)</div><div class="big">฿' + baht(s.unpaidTotal) + '</div></div>' +
        (s.overdueCount ? '<span class="chip overdue">เลยกำหนด ' + s.overdueCount + ' บิล</span>' : '<span class="chip pending">รอชำระ</span>');
    }
    $('asOf').textContent = 'ข้อมูล ณ วันที่ ' + thDate(s.asOf) + ' · ดึงจากระบบหอพัก (อ่านอย่างเดียว) ' + (CFG.CONTACT_TEXT || '');

    if (!j.bills.length) { list.innerHTML = '<div class="card muted">ยังไม่มีรายการบิล</div>'; return; }
    list.innerHTML = j.bills.map(function (b, i) { return billHtml(b, i); }).join('');
    list.querySelectorAll('.bill-h').forEach(function (h) {
      h.addEventListener('click', function () { toggleBill(h.parentNode, h.dataset.month); });
    });
  }

  function billHtml(b, i) {
    var line2 = '';
    if (b.status === 'paid') line2 = 'ชำระเมื่อ ' + (thDate(b.paidDate) || '-') + (b.method ? ' · ' + esc(b.method) : '');
    else if (b.status === 'overdue') line2 = 'ครบกำหนด ' + thDate(b.dueDate) + ' (เลย ' + b.daysOverdue + ' วัน)';
    else if (b.status === 'partial') line2 = 'ชำระแล้ว ฿' + baht(b.paidAmount) + ' · คงเหลือ ฿' + baht(b.remaining);
    else line2 = 'ครบกำหนด ' + thDate(b.dueDate) + (b.appointDate ? ' · นัดจ่าย ' + thDate(b.appointDate) : '');
    return '<div class="bill" data-i="' + i + '"><button class="bill-h" data-month="' + esc(b.month) + '" aria-expanded="false">' +
      '<div><div class="m">' + esc(b.month) + '</div><div class="s">' + line2 + '</div></div>' +
      '<div class="r"><div class="amt">฿' + baht(b.status === 'paid' ? b.paidAmount || b.due : b.due) + '</div><span class="chip ' + b.status + '">' + STATUS_TXT[b.status] + '</span></div>' +
      '</button><div class="bill-b" hidden></div></div>';
  }

  var detailCache = {};
  function toggleBill(card, month) {
    var body = card.querySelector('.bill-b'), head = card.querySelector('.bill-h');
    if (!body.hidden) { body.hidden = true; head.setAttribute('aria-expanded', 'false'); return; }
    body.hidden = false; head.setAttribute('aria-expanded', 'true');
    if (body.dataset.loaded) return;
    body.innerHTML = '<span class="muted">กำลังโหลดรายละเอียด…</span>';
    var done = function (inv) { body.innerHTML = detailHtml(inv, card.dataset.i); body.dataset.loaded = '1'; };
    if (detailCache[month]) return done(detailCache[month]);
    call('bill', { month: month }).then(function (j) {
      if (!j.ok) { body.innerHTML = '<span class="muted">' + esc(j.error || 'โหลดไม่สำเร็จ') + '</span>'; return; }
      detailCache[month] = j.invoice; done(j.invoice);
    }).catch(function () { body.innerHTML = '<span class="muted">เชื่อมต่อไม่ได้</span>'; });
  }

  function detailHtml(inv, idx) {
    var rows = '';
    function row(k, v, sub) { rows += '<div class="row"><span class="k">' + k + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</span><span>฿' + baht(v) + '</span></div>'; }
    row('ค่าห้อง', inv.rent);
    if (inv.elec && (inv.elec.amount || inv.elec.units)) row('ค่าไฟ', inv.elec.amount, 'มิเตอร์ ' + num(inv.elec.before) + ' → ' + num(inv.elec.after) + ' = ' + num(inv.elec.units) + ' หน่วย × ' + baht(inv.elec.rate));
    if (inv.water && (inv.water.amount || inv.water.units)) row('ค่าน้ำ', inv.water.amount, 'มิเตอร์ ' + num(inv.water.before) + ' → ' + num(inv.water.after) + ' = ' + num(inv.water.units) + ' หน่วย × ' + baht(inv.water.rate));
    if (inv.mach && (inv.mach.amount || inv.mach.units)) row('ค่าน้ำเครื่อง', inv.mach.amount, num(inv.mach.units) + ' หน่วย');
    if (inv.pump) row('ค่าสูบน้ำ', inv.pump);
    if (inv.other) row('ค่าอื่นๆ', inv.other);
    rows += '<div class="row tot"><span>รวมทั้งสิ้น</span><span>฿' + baht(inv.total) + '</span></div>';
    if (inv.estimated) rows += '<p class="sub">* ยังไม่มีใบแจ้งหนี้ของเดือนนี้ในระบบ — แสดงเฉพาะค่าเช่าพื้นฐาน</p>';
    return rows;
  }

  // ---------- Profile / เปลี่ยนเบอร์ ----------
  function loadProfile() {
    call('profile').then(function (j) {
      if (!j.ok) return;
      $('pPhone').textContent = j.phoneMasked || '—';
      renderReqs(j.requests || []);
    }).catch(function () {});
  }
  function renderReqs(reqs) {
    var el = $('reqList');
    if (!reqs.length) { el.textContent = 'ยังไม่มีคำขอ'; return; }
    el.innerHTML = reqs.map(function (r) {
      var cls = r.status === 'ยืนยันแล้ว' ? 'paid' : r.status === 'รอยืนยัน' ? 'pending' : 'overdue';
      var extra = r.status === 'ยืนยันแล้ว' ? '<div class="sub">เจ้าของยืนยันแล้ว — เมื่ออัปเดตในระบบ ให้ใช้เบอร์ใหม่เข้าสู่ระบบ</div>' : '';
      var note = r.note ? '<div class="sub">หมายเหตุ: ' + esc(r.note) + '</div>' : '';
      var cancel = r.status === 'รอยืนยัน' ? '<button class="ghost" data-cancel="' + esc(r.id) + '">ยกเลิกคำขอ</button>' : '';
      return '<div class="req"><div>เบอร์ใหม่ ' + esc(r.newPhoneMasked) + ' <span class="chip ' + cls + '">' + esc(r.status) + '</span></div>' +
        '<div class="sub">ส่งเมื่อ ' + esc(r.at) + '</div>' + extra + note + cancel + '</div>';
    }).join('');
    el.querySelectorAll('[data-cancel]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('ยกเลิกคำขอเปลี่ยนเบอร์นี้?')) return;
        loading(true);
        call('cancelRequest', { id: b.dataset.cancel }).then(function (j) {
          setMsg($('phoneMsg'), j.ok ? 'ยกเลิกคำขอแล้ว' : (j.error || 'ยกเลิกไม่สำเร็จ'), j.ok ? 'okk' : 'err'); loadProfile();
        }).catch(function () {}).then(function () { loading(false); });
      });
    });
  }

  $('formPhone').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var np = $('inNewPhone').value.trim();
    var digits = np.replace(/\D/g, '');
    if (!/^0\d{8,9}$/.test(digits)) { setMsg($('phoneMsg'), 'เบอร์โทรไม่ถูกต้อง (ขึ้นต้นด้วย 0 และมี 9–10 หลัก)', 'err'); return; }
    if (!window.confirm('ส่งคำขอเปลี่ยนเบอร์เป็น ' + digits + ' ?\n\nเจ้าของจะตรวจสอบและยืนยันก่อน ระบบยังไม่เปลี่ยนทันที')) return;
    setMsg($('phoneMsg'), ''); $('btnPhone').disabled = true; loading(true);
    call('requestPhone', { newPhone: digits }).then(function (j) {
      if (j.ok) { $('inNewPhone').value = ''; setMsg($('phoneMsg'), j.message || 'ส่งคำขอแล้ว', 'okk'); loadProfile(); }
      else setMsg($('phoneMsg'), j.error || 'ส่งคำขอไม่สำเร็จ', 'err');
    }).catch(function () { setMsg($('phoneMsg'), 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่', 'err'); })
      .then(function () { $('btnPhone').disabled = false; loading(false); });
  });

  // ---------- เริ่มต้น ----------
  $('brandName').textContent = CFG.APARTMENT_NAME || 'ARapart';
  $('footTxt').textContent = (CFG.APARTMENT_NAME || 'ARapart') + ' Tenant Portal v' + VERSION;
  if (!CFG.API_URL || /PASTE_YOUR/.test(CFG.API_URL)) {
    $('viewLogin').hidden = false;
    setMsg($('loginMsg'), 'ยังไม่ได้ตั้งค่า API_URL ในไฟล์ docs/config.js', 'err');
    $('btnLogin').disabled = true;
  } else if (loadSession()) { enterHome(); }
  else { $('viewLogin').hidden = false; }
})();
