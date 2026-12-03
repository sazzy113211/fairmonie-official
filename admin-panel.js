/*!
 * FairMonie Pay — Admin Console & Notification Module v1.1
 * --------------------------------------------------------
 * - Admin login: ebuka1132@gmail.com / sazzy1132 (entered on the normal login screen)
 * - Captures every payment confirmation tap ("I have paid", "I have made the bank transfer")
 * - Admin approves payments -> sends Fair Code 113211PAYID to the user's notification
 * - Users get a notification bell with unread badge + auto-popup modal showing the code
 * - Code is tap-to-copy; bell sits above the live-chat bubble to avoid overlap
 */
(function () {
  'use strict';

  if (window.__FM_ADMIN_LOADED__) return;
  window.__FM_ADMIN_LOADED__ = true;

  /* ------------------------------------------------------------------ */
  /* Configuration                                                       */
  /* ------------------------------------------------------------------ */
  var ADMIN_EMAIL = 'ebuka1132@gmail.com';
  var ADMIN_PASS = 'sazzy1132';
  var PAY_CODE = '113211PAYID';
  var REQ_KEY = 'fm_paymentRequests';

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */
  function jget(key, dflt) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : dflt;
    } catch (e) { return dflt; }
  }
  function jset(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function currentUser() { return jget('currentUser', null); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function ago(ts) {
    var d = Date.now() - ts;
    if (d < 60e3) return 'Just now';
    if (d < 3600e3) return Math.floor(d / 60e3) + 'm ago';
    if (d < 86400e3) return Math.floor(d / 3600e3) + 'h ago';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
      ' ' + new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function nkey(email) { return 'fm_notifications_' + String(email).toLowerCase(); }
  function getNotifs(email) { return jget(nkey(email), []); }
  function pushNotif(email, n) {
    var list = getNotifs(email);
    list.unshift(n);
    jset(nkey(email), list.slice(0, 100));
  }
  function detectAmount(el) {
    /* 1. nearest ancestor carrying a ₦ / NGN amount */
    var node = el, tries = 0;
    while (node && tries < 6) {
      var m = (node.textContent || '').match(/(?:₦|NGN\s*)\s?([\d][\d,]*(?:\.\d{1,2})?)/);
      if (m) return '₦' + m[1];
      node = node.parentElement; tries++;
    }
    /* 2. fee / amount labels */
    node = el; tries = 0;
    while (node && tries < 6) {
      var m2 = (node.textContent || '').match(/(?:fee|amount)[^\d]{0,24}([\d][\d,]*(?:\.\d{1,2})?)/i);
      if (m2) return '₦' + m2[1];
      node = node.parentElement; tries++;
    }
    /* 3. whole page scan */
    var page = (document.body.textContent || '').match(/(?:₦|NGN\s*)\s?([\d][\d,]*(?:\.\d{1,2})?)/);
    if (page) return '₦' + page[1];
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Injected styles                                                     */
  /* ------------------------------------------------------------------ */
  var CSS = ''
    + '.fm-clear{list-style:none;margin:0;padding:0}'
    + '#fmadm-root{position:fixed;inset:0;z-index:2147483000;background:#f1f5f9;display:flex;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}'
    + '#fmadm-root *{box-sizing:border-box}'
    + '.fmadm-top{background:#0f172a;color:#fff;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;box-shadow:0 2px 10px rgba(0,0,0,.25)}'
    + '.fmadm-logo{width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#16a34a,#15803d);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;color:#fff;letter-spacing:-.5px}'
    + '.fmadm-brand{font-size:16px;font-weight:700;line-height:1.1}'
    + '.fmadm-brand small{display:block;font-weight:500;font-size:11px;color:#94a3b8}'
    + '.fmadm-badge{background:#16a34a;color:#fff;font-size:10px;font-weight:800;letter-spacing:1.2px;padding:4px 9px;border-radius:999px}'
    + '.fmadm-chip{background:#1e293b;border:1px solid #334155;color:#cbd5e1;font-size:12px;padding:6px 11px;border-radius:999px}'
    + '.fmadm-spacer{flex:1}'
    + '.fmadm-btn{border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:13px;font-weight:600;padding:8px 14px;border-radius:10px;cursor:pointer;transition:.15s}'
    + '.fmadm-btn:hover{background:#273449}'
    + '.fmadm-btn.danger{border-color:#7f1d1d;color:#fca5a5}'
    + '.fmadm-btn.danger:hover{background:#2a1215}'
    + '.fmadm-body{flex:1;overflow-y:auto;padding:18px;max-width:960px;width:100%;margin:0 auto}'
    + '.fmadm-tabs{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}'
    + '.fmadm-tab{padding:9px 16px;border-radius:10px;font-size:13.5px;font-weight:600;cursor:pointer;border:1px solid transparent;background:#e2e8f0;color:#475569;transition:.15s}'
    + '.fmadm-tab:hover{background:#d5dfe9}'
    + '.fmadm-tab.on{background:#16a34a;color:#fff;box-shadow:0 3px 10px rgba(22,163,74,.35)}'
    + '.fmadm-count{display:inline-block;background:rgba(255,255,255,.25);border-radius:999px;font-size:11px;padding:1px 7px;margin-left:6px;font-weight:700}'
    + '.fmadm-tab:not(.on) .fmadm-count{background:#cbd5e1;color:#334155}'
    + '.fmadm-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}'
    + '.fmadm-stat{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px}'
    + '.fmadm-stat b{display:block;font-size:22px;font-weight:800;color:#0f172a}'
    + '.fmadm-stat span{font-size:11.5px;color:#64748b;font-weight:600;letter-spacing:.4px;text-transform:uppercase}'
    + '.fmadm-stat.amber b{color:#b45309}.fmadm-stat.green b{color:#15803d}'
    + '.fmadm-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;margin-bottom:12px;box-shadow:0 1px 3px rgba(15,23,42,.06)}'
    + '.fmadm-row{display:flex;align-items:flex-start;gap:12px}'
    + '.fmadm-ava{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#dcfce7,#bbf7d0);color:#15803d;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;flex-shrink:0}'
    + '.fmadm-who{flex:1;min-width:0}'
    + '.fmadm-who b{display:block;font-size:15px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.fmadm-who span{font-size:12.5px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}'
    + '.fmadm-pill{font-size:10.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;padding:4px 10px;border-radius:999px;white-space:nowrap}'
    + '.fmadm-pill.pending{background:#fef3c7;color:#92400e}'
    + '.fmadm-pill.approved{background:#dcfce7;color:#166534}'
    + '.fmadm-pill.rejected{background:#fee2e2;color:#991b1b}'
    + '.fmadm-meta{display:flex;gap:14px;flex-wrap:wrap;margin:12px 0 0 56px;font-size:12.5px;color:#475569}'
    + '.fmadm-meta i{font-style:normal;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:4px 9px}'
    + '.fmadm-meta i.amt{background:#f0fdf4;border-color:#bbf7d0;color:#15803d;font-weight:700}'
    + '.fmadm-actions{display:flex;gap:8px;margin:12px 0 0 56px;flex-wrap:wrap}'
    + '.fmadm-abtn{border:none;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:700;cursor:pointer;transition:.15s}'
    + '.fmadm-abtn.ok{background:#16a34a;color:#fff;box-shadow:0 2px 8px rgba(22,163,74,.3)}'
    + '.fmadm-abtn.ok:hover{background:#15803d}'
    + '.fmadm-abtn.no{background:#fff;color:#b91c1c;border:1px solid #fecaca}'
    + '.fmadm-abtn.no:hover{background:#fef2f2}'
    + '.fmadm-note{margin:10px 0 0 56px;font-size:12.5px;color:#15803d;background:#f0fdf4;border:1px dashed #86efac;border-radius:10px;padding:8px 12px}'
    + '.fmadm-empty{text-align:center;padding:70px 20px;color:#64748b}'
    + '.fmadm-empty b{display:block;font-size:16px;color:#334155;margin-bottom:6px}'
    + '.fmadm-toast{position:fixed;top:16px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:11px 18px;border-radius:12px;font-size:13.5px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.3);z-index:2147483600;max-width:90vw;text-align:center}'
    + '.fmadm-toast.err{background:#7f1d1d}'
    + '@media(max-width:640px){.fmadm-stats{grid-template-columns:1fr 1fr}.fmadm-meta,.fmadm-actions,.fmadm-note{margin-left:0}.fmadm-row{gap:10px}}'
    /* user bell */
    + '#fmnot-bell{position:fixed;right:16px;bottom:96px;width:52px;height:52px;border-radius:50%;background:#16a34a;color:#fff;border:none;cursor:pointer;z-index:2147482000;box-shadow:0 6px 20px rgba(22,163,74,.45);display:flex;align-items:center;justify-content:center;transition:.2s}'
    + '#fmnot-bell:hover{transform:scale(1.06)}'
    + '#fmnot-bell.has-unread{animation:fmnotPulse 1.8s infinite}'
    + '#fmnot-bell svg{width:24px;height:24px}'
    + '#fmnot-badge{position:absolute;top:-4px;right:-4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;min-width:20px;height:20px;border-radius:999px;display:flex;align-items:center;justify-content:center;padding:0 5px;border:2px solid #fff}'
    + '#fmnot-panel{position:fixed;right:12px;bottom:158px;width:min(92vw,350px);max-height:min(70vh,480px);background:#fff;border-radius:18px;box-shadow:0 18px 50px rgba(15,23,42,.28);z-index:2147482500;display:flex;flex-direction:column;overflow:hidden;border:1px solid #e2e8f0}'
    + '.fmnot-head{background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between}'
    + '.fmnot-head b{font-size:15px}'
    + '.fmnot-head button{background:rgba(255,255,255,.18);border:none;color:#fff;font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:999px;cursor:pointer}'
    + '.fmnot-list{overflow-y:auto;padding:10px}'
    + '.fmnot-item{border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;margin-bottom:8px;background:#f8fafc}'
    + '.fmnot-item.unread{background:#f0fdf4;border-color:#bbf7d0}'
    + '.fmnot-item b{display:block;font-size:13.5px;color:#0f172a;margin-bottom:3px}'
    + '.fmnot-item p{margin:0;font-size:12.5px;color:#475569;line-height:1.45}'
    + '.fmnot-time{font-size:11px;color:#94a3b8;margin-top:6px;display:block}'
    + '.fmnot-code{margin-top:9px;background:#0f172a;color:#4ade80;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:16px;font-weight:800;letter-spacing:1.5px;text-align:center;padding:11px 10px;border-radius:10px;cursor:pointer;position:relative;user-select:all}'
    + '.fmnot-code:hover{background:#1e293b}'
    + '.fmnot-code small{display:block;font-size:9.5px;letter-spacing:.6px;color:#94a3b8;font-weight:600;margin-bottom:3px}'
    + '.fmnot-empty{text-align:center;padding:46px 16px;color:#94a3b8;font-size:13px}'
    + '@media(max-width:480px){#fmnot-panel{right:8px;left:8px;width:auto}}'
    /* auto-popup code modal */
    + '#fmnot-modal{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:2147483400;display:flex;align-items:center;justify-content:center;padding:20px;animation:fmnotFade .2s}'
    + '.fmnot-modal-card{background:#fff;border-radius:22px;max-width:400px;width:100%;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,.35);animation:fmnotPop .25s}'
    + '.fmnot-modal-head{background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;padding:20px;display:flex;align-items:center;gap:12px}'
    + '.fmnot-modal-ico{width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;flex-shrink:0}'
    + '.fmnot-modal-ico svg{width:22px;height:22px}'
    + '.fmnot-modal-head b{font-size:16.5px}'
    + '.fmnot-modal-body{padding:20px}'
    + '.fmnot-modal-body p{margin:0 0 4px;font-size:13.5px;color:#475569;line-height:1.55}'
    + '#fmnot-modal-ok{width:100%;background:#16a34a;color:#fff;border:none;font-size:14.5px;font-weight:800;padding:13px;border-radius:12px;cursor:pointer;margin-top:14px}'
    + '#fmnot-modal-ok:hover{background:#15803d}'
    + '@keyframes fmnotFade{from{opacity:0}to{opacity:1}}'
    + '@keyframes fmnotPop{from{transform:scale(.9);opacity:0}to{transform:scale(1);opacity:1}}'
    + '@keyframes fmnotPulse{0%{box-shadow:0 6px 20px rgba(22,163,74,.45),0 0 0 0 rgba(22,163,74,.55)}70%{box-shadow:0 6px 20px rgba(22,163,74,.45),0 0 0 16px rgba(22,163,74,0)}100%{box-shadow:0 6px 20px rgba(22,163,74,.45),0 0 0 0 rgba(22,163,74,0)}}';

  var styleEl = document.createElement('style');
  styleEl.id = 'fmadm-style';
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  function toast(msg, isErr) {
    var t = document.createElement('div');
    t.className = 'fmadm-toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .3s';
      t.style.opacity = '0';
      setTimeout(function () { t.remove(); }, 320);
    }, 2600);
  }

  /* ------------------------------------------------------------------ */
  /* 1. Admin login interception + signup guard                          */
  /* ------------------------------------------------------------------ */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.querySelectorAll) return;
    var emailEl = form.querySelector('input[type="email"], input[name="email" i], input[placeholder*="mail" i]');
    if (!emailEl) return;
    var email = (emailEl.value || '').trim().toLowerCase();
    if (email !== ADMIN_EMAIL) return;

    var pwds = form.querySelectorAll('input[type="password"]');
    var pwd = pwds.length ? (pwds[0].value || '') : '';

    if (pwds.length >= 2) {
      /* admin email used on the sign-up form -> block registration */
      e.preventDefault();
      e.stopPropagation();
      toast('This email is reserved for official admin use. Please register with a different email.', true);
      return;
    }
    if (pwd === ADMIN_PASS) {
      /* correct admin credentials -> open admin console, skip user login */
      e.preventDefault();
      e.stopImmediatePropagation();
      openAdmin();
    }
    /* wrong password -> fall through to the app's normal "Incorrect login details" */
  }, true);

  /* ------------------------------------------------------------------ */
  /* 2. Payment tap capture                                              */
  /* ------------------------------------------------------------------ */
  var PAY_TEXTS = ['i have paid', 'i have made the bank transfer', 'yes, i have made the transfer'];

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('button,[role="button"]');
    if (!btn) return;
    var txt = (btn.textContent || '').trim().toLowerCase();
    var hit = null;
    for (var i = 0; i < PAY_TEXTS.length; i++) {
      if (txt.indexOf(PAY_TEXTS[i]) !== -1) { hit = PAY_TEXTS[i]; break; }
    }
    if (!hit) return;
    recordPayment(btn, txt, hit);
  }, true);

  function recordPayment(btn, txt, hit) {
    var u = currentUser();
    if (!u || !u.email) return;
    var now = Date.now();
    var body = document.body.textContent || '';
    var amount, type;
    if (/premium|upgrade/i.test(body)) {
      type = 'Account Upgrade (Premium)';
      var um = body.match(/transfer exactly\s*₦\s?([\d][\d,]*(?:\.\d{1,2})?)/i);
      amount = um ? '₦' + um[1] : (detectAmount(btn) || 'Not specified');
    } else if (/fair\s?code/i.test(body)) {
      type = 'Fair Code Purchase';
      var fm = body.match(/transfer exactly\s*₦\s?([\d][\d,]*(?:\.\d{1,2})?)/i) ||
               body.match(/fair\s?code\s*[-–]\s*₦\s?([\d][\d,]*(?:\.\d{1,2})?)/i);
      amount = fm ? '₦' + fm[1] : (detectAmount(btn) || 'Not specified');
    } else {
      type = txt.indexOf('paid') !== -1 ? 'Payment (screenshot provided)' : 'Bank Transfer Payment';
      amount = detectAmount(btn) || 'Not specified';
    }
    var reqs = jget(REQ_KEY, []);
    var dup = reqs.some(function (r) {
      return r.email === u.email && r.amount === amount && r.status === 'pending' && (now - r.ts) < 6e5;
    });
    if (dup) return;
    reqs.unshift({
      id: 'PM' + now + Math.floor(Math.random() * 900 + 100),
      name: u.name || 'User',
      email: u.email,
      amount: amount,
      type: type,
      ts: now,
      status: 'pending'
    });
    jset(REQ_KEY, reqs.slice(0, 200));
  }

  /* ------------------------------------------------------------------ */
  /* 3. Admin console                                                    */
  /* ------------------------------------------------------------------ */
  var adminRoot = null, adminTab = 'approvals';

  function openAdmin() {
    if (adminRoot) return;
    adminRoot = document.createElement('div');
    adminRoot.id = 'fmadm-root';
    adminRoot.innerHTML =
      '<div class="fmadm-top">' +
        '<div class="fmadm-logo">FM</div>' +
        '<div class="fmadm-brand">FairMonie Pay<small>Admin Console</small></div>' +
        '<span class="fmadm-badge">ADMIN</span>' +
        '<span class="fmadm-chip">' + esc(ADMIN_EMAIL) + '</span>' +
        '<div class="fmadm-spacer"></div>' +
        '<button class="fmadm-btn" id="fmadm-refresh">Refresh</button>' +
        '<button class="fmadm-btn danger" id="fmadm-logout">Logout</button>' +
      '</div>' +
      '<div class="fmadm-body">' +
        '<div class="fmadm-tabs">' +
          '<button class="fmadm-tab on" data-tab="approvals">Payment Approvals <span class="fmadm-count" id="fmadm-pcount">0</span></button>' +
          '<button class="fmadm-tab" data-tab="users">Registered Users <span class="fmadm-count" id="fmadm-ucount">0</span></button>' +
        '</div>' +
        '<div id="fmadm-content"></div>' +
      '</div>';
    document.body.appendChild(adminRoot);
    adminRoot.querySelector('#fmadm-logout').addEventListener('click', closeAdmin);
    adminRoot.querySelector('#fmadm-refresh').addEventListener('click', function () { renderAdmin(); toast('Refreshed'); });
    adminRoot.querySelectorAll('.fmadm-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        adminTab = b.getAttribute('data-tab');
        adminRoot.querySelectorAll('.fmadm-tab').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        renderAdmin();
      });
    });
    renderAdmin();
  }

  function closeAdmin() {
    if (adminRoot) { adminRoot.remove(); adminRoot = null; }
    toast('Admin logged out');
  }

  function requests() { return jget(REQ_KEY, []); }

  function renderAdmin() {
    if (!adminRoot) return;
    var c = adminRoot.querySelector('#fmadm-content');
    var reqs = requests();
    var users = jget('registeredUsers', []);
    adminRoot.querySelector('#fmadm-pcount').textContent = reqs.length;
    adminRoot.querySelector('#fmadm-ucount').textContent = users.length;

    if (adminTab === 'approvals') {
      var pending = reqs.filter(function (r) { return r.status === 'pending'; }).length;
      var approved = reqs.filter(function (r) { return r.status === 'approved'; }).length;
      var html =
        '<div class="fmadm-stats">' +
          '<div class="fmadm-stat amber"><b>' + pending + '</b><span>Pending</span></div>' +
          '<div class="fmadm-stat green"><b>' + approved + '</b><span>Approved</span></div>' +
          '<div class="fmadm-stat"><b>' + reqs.length + '</b><span>Total Requests</span></div>' +
        '</div>';
      if (!reqs.length) {
        html += '<div class="fmadm-empty"><b>No payment requests yet</b>When a user makes a payment and taps "I have made payment", it will appear here for approval.</div>';
      } else {
        reqs.forEach(function (r) {
          html +=
            '<div class="fmadm-card">' +
              '<div class="fmadm-row">' +
                '<div class="fmadm-ava">' + esc((r.name || 'U').charAt(0).toUpperCase()) + '</div>' +
                '<div class="fmadm-who"><b>' + esc(r.name) + '</b><span>' + esc(r.email) + '</span></div>' +
                '<span class="fmadm-pill ' + esc(r.status) + '">' + esc(r.status) + '</span>' +
              '</div>' +
              '<div class="fmadm-meta">' +
                '<i class="amt">' + esc(r.amount) + '</i>' +
                '<i>' + esc(r.type) + '</i>' +
                '<i>' + ago(r.ts) + '</i>' +
                '<i>ID: ' + esc(r.id) + '</i>' +
              '</div>';
          if (r.status === 'pending') {
            html +=
              '<div class="fmadm-actions">' +
                '<button class="fmadm-abtn ok" data-approve="' + esc(r.id) + '">Approve &amp; Send Code</button>' +
                '<button class="fmadm-abtn no" data-reject="' + esc(r.id) + '">Reject</button>' +
              '</div>';
          } else if (r.status === 'approved') {
            html += '<div class="fmadm-note">Fair Code <b>' + PAY_CODE + '</b> sent to ' + esc(r.name) + '\'s notification' + (r.approvedAt ? ' &middot; ' + ago(r.approvedAt) : '') + '</div>';
          } else {
            html += '<div class="fmadm-actions"><button class="fmadm-abtn ok" data-approve="' + esc(r.id) + '">Approve &amp; Send Code</button></div>';
          }
          html += '</div>';
        });
      }
      c.innerHTML = html;
      c.querySelectorAll('[data-approve]').forEach(function (b) {
        b.addEventListener('click', function () { approveReq(b.getAttribute('data-approve')); });
      });
      c.querySelectorAll('[data-reject]').forEach(function (b) {
        b.addEventListener('click', function () { rejectReq(b.getAttribute('data-reject')); });
      });
    } else {
      var uh = '<div class="fmadm-stats">' +
        '<div class="fmadm-stat"><b>' + users.length + '</b><span>Accounts</span></div>' +
        '<div class="fmadm-stat green"><b>' + reqs.filter(function (r) { return r.status === 'approved'; }).length + '</b><span>Codes Sent</span></div>' +
        '<div class="fmadm-stat amber"><b>' + reqs.filter(function (r) { return r.status === 'pending'; }).length + '</b><span>Awaiting Approval</span></div>' +
      '</div>';
      if (!users.length) {
        uh += '<div class="fmadm-empty"><b>No registered users</b>User accounts created on this device will be listed here.</div>';
      } else {
        users.forEach(function (u) {
          var bal = parseFloat(localStorage.getItem('userBalance_' + u.email) || '0') || 0;
          var txs = jget('userTransactions_' + u.email, []);
          var codes = getNotifs(u.email).filter(function (n) { return n.code; }).length;
          uh +=
            '<div class="fmadm-card">' +
              '<div class="fmadm-row">' +
                '<div class="fmadm-ava">' + esc((u.name || 'U').charAt(0).toUpperCase()) + '</div>' +
                '<div class="fmadm-who"><b>' + esc(u.name) + '</b><span>' + esc(u.email) + '</span></div>' +
                '<span class="fmadm-pill approved">Active</span>' +
              '</div>' +
              '<div class="fmadm-meta">' +
                '<i class="amt">Balance: ₦' + bal.toLocaleString() + '.00</i>' +
                '<i>' + txs.length + ' transaction' + (txs.length === 1 ? '' : 's') + '</i>' +
                '<i>' + codes + ' fair code' + (codes === 1 ? '' : 's') + ' issued</i>' +
              '</div>' +
            '</div>';
        });
      }
      c.innerHTML = uh;
    }
  }

  function approveReq(id) {
    var reqs = requests();
    var r = null;
    reqs.forEach(function (x) { if (x.id === id) r = x; });
    if (!r) return;
    r.status = 'approved';
    r.approvedAt = Date.now();
    jset(REQ_KEY, reqs);
    pushNotif(r.email, {
      id: 'NT' + Date.now(),
      title: 'Fair Code Approved',
      message: 'Hello ' + (r.name || 'user') + ', your payment of ' + r.amount + ' has been confirmed by admin. Your Fair Code is below — use it for withdrawals and secure transactions. Tap the code to copy.',
      code: PAY_CODE,
      ts: Date.now(),
      read: false
    });
    renderAdmin();
    toast('Approved. Code ' + PAY_CODE + ' sent to ' + r.name + "'s notification");
  }

  function rejectReq(id) {
    var reqs = requests();
    var r = null;
    reqs.forEach(function (x) { if (x.id === id) r = x; });
    if (!r) return;
    r.status = 'rejected';
    r.rejectedAt = Date.now();
    jset(REQ_KEY, reqs);
    pushNotif(r.email, {
      id: 'NT' + Date.now(),
      title: 'Payment Rejected',
      message: 'Hello ' + (r.name || 'user') + ', your payment of ' + r.amount + ' could not be verified. Please contact support with your transaction receipt or try again.',
      ts: Date.now(),
      read: false
    });
    renderAdmin();
    toast('Payment request rejected and user notified', true);
  }

  /* ------------------------------------------------------------------ */
  /* 4. User notification bell                                           */
  /* ------------------------------------------------------------------ */
  var bell = null, panel = null, panelOpen = false, lastUserEmail = null;

  var BELL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

  function ensureBell() {
    var u = currentUser();
    var email = u && u.email ? String(u.email).toLowerCase() : null;
    if (email !== lastUserEmail) {
      lastUserEmail = email;
      if (panel) { panel.remove(); panel = null; panelOpen = false; }
      if (bell) { bell.remove(); bell = null; }
    }
    if (!email) return;
    /* self-heal: if the bell was created while <body> was missing (head-script race), rebuild it */
    if (bell && !bell.isConnected) bell = null;
    if (!bell) {
      bell = document.createElement('button');
      bell.id = 'fmnot-bell';
      bell.setAttribute('aria-label', 'Notifications');
      bell.innerHTML = BELL_SVG + '<span id="fmnot-badge" style="display:none">0</span>';
      bell.addEventListener('click', togglePanel);
      document.body.appendChild(bell);
    }
    var notifs = getNotifs(email);
    var unread = notifs.filter(function (n) { return !n.read; }).length;
    var badge = bell.querySelector('#fmnot-badge');
    if (unread > 0) {
      badge.style.display = 'flex'; badge.textContent = unread > 9 ? '9+' : unread;
      bell.classList.add('has-unread');
    } else {
      badge.style.display = 'none'; bell.classList.remove('has-unread');
    }
    if (panelOpen) renderPanel(email, notifs);
    maybePopupCode(email, notifs);
  }

  /* ---- auto-popup: Fair Code arrives as a centred modal on the page ---- */
  function maybePopupCode(email, notifs) {
    if (document.getElementById('fmnot-modal')) return;  /* already showing */
    if (document.getElementById('fmadm-root')) return;   /* admin console open */
    var target = null;
    for (var i = 0; i < notifs.length; i++) {
      var n = notifs[i];
      if (n.code && !n.read && !n.popupShown) { target = n; break; }
    }
    if (!target) return;
    target.popupShown = true;
    jset(nkey(email), notifs);
    showCodeModal(target);
  }

  function showCodeModal(n) {
    var old = document.getElementById('fmnot-modal');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'fmnot-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', 'Fair code notification');
    wrap.innerHTML =
      '<div class="fmnot-modal-card">' +
        '<div class="fmnot-modal-head">' +
          '<div class="fmnot-modal-ico">' + BELL_SVG + '</div>' +
          '<b>' + esc(n.title || 'Notification') + '</b>' +
        '</div>' +
        '<div class="fmnot-modal-body">' +
          '<p>' + esc(n.message || '') + '</p>' +
          (n.code ? '<div class="fmnot-code" data-code="' + esc(n.code) + '"><small>FAIR CODE — TAP TO COPY</small>' + esc(n.code) + '</div>' : '') +
          '<button id="fmnot-modal-ok">Got it</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    var codeEl = wrap.querySelector('.fmnot-code');
    if (codeEl) codeEl.addEventListener('click', function () {
      copyText(codeEl.getAttribute('data-code'));
      toast('Fair Code copied: ' + codeEl.getAttribute('data-code'));
    });
    function close() { wrap.remove(); }
    wrap.querySelector('#fmnot-modal-ok').addEventListener('click', close);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
  }

  function togglePanel() {
    if (panelOpen) { closePanel(); return; }
    panelOpen = true;
    panel = document.createElement('div');
    panel.id = 'fmnot-panel';
    document.body.appendChild(panel);
    renderPanel(lastUserEmail, getNotifs(lastUserEmail));
  }

  function closePanel() {
    panelOpen = false;
    if (panel) { panel.remove(); panel = null; }
  }

  function renderPanel(email, notifs) {
    if (!panel) return;
    var items = '';
    if (!notifs.length) {
      items = '<div class="fmnot-empty">No notifications yet.<br>Your Fair Code will appear here after admin confirms your payment.</div>';
    } else {
      notifs.forEach(function (n) {
        items +=
          '<div class="fmnot-item' + (n.read ? '' : ' unread') + '">' +
            '<b>' + (n.read ? '' : '<span style="color:#16a34a">&#9679;</span> ') + esc(n.title) + '</b>' +
            '<p>' + esc(n.message) + '</p>' +
            (n.code ? '<div class="fmnot-code" data-code="' + esc(n.code) + '"><small>FAIR CODE — TAP TO COPY</small>' + esc(n.code) + '</div>' : '') +
            '<span class="fmnot-time">' + ago(n.ts) + '</span>' +
          '</div>';
      });
    }
    panel.innerHTML =
      '<div class="fmnot-head"><b>Notifications</b><button id="fmnot-close">Close</button></div>' +
      '<div class="fmnot-list">' + items + '</div>';
    panel.querySelector('#fmnot-close').addEventListener('click', closePanel);
    panel.querySelectorAll('.fmnot-code').forEach(function (el) {
      el.addEventListener('click', function () {
        var code = el.getAttribute('data-code');
        copyText(code);
        toast('Fair Code copied: ' + code);
      });
    });
    /* mark all as read while the panel is open */
    var changed = false;
    notifs.forEach(function (n) { if (!n.read) { n.read = true; changed = true; } });
    if (changed) jset(nkey(email), notifs);
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).catch(function () { fallbackCopy(txt); });
    } else fallbackCopy(txt);
  }
  function fallbackCopy(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }

  /* poll + cross-tab sync */
  setInterval(ensureBell, 2500);
  window.addEventListener('storage', function (e) {
    if (e.key && (e.key === REQ_KEY || e.key.indexOf('fm_notifications_') === 0 || e.key === 'currentUser')) {
      ensureBell();
      if (adminRoot) renderAdmin();
    }
  });

  /* initial kick (body may not exist yet when this head script runs) + re-render admin if open */
  if (document.body) {
    ensureBell();
  } else {
    document.addEventListener('DOMContentLoaded', ensureBell);
  }
  setInterval(function () { if (adminRoot) renderAdmin(); }, 4000);

  console.log('[FairMonie] Admin console module loaded v1.1');
})();
