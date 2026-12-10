/* Shared header, bottom tabs and account dialog */
'use strict';
const $ = id => document.getElementById(id);
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }
function setStatus(id, text, type = '') { const n = $(id); if (!n) return; n.textContent = text; n.className = 'status ' + type; }
async function currentUser() { const db = await window.RashdyDBReady; const s = await db.getSession(); return s && !s.user.is_anonymous ? s.user : null; }
/* Runs now if the session is already known, and again on every change */
function onUser(fn) { window.addEventListener('rashdy:user', e => fn(e.detail)); if (window.rashdyUser !== undefined) fn(window.rashdyUser); }
function openLogin() { if (!$('authDialog').open) $('authDialog').showModal(); }

(function () {
  const page = document.body.dataset.page;
  const links = [['home', '/', '🎮', 'الألعاب'], ['friends', '/friends.html', '⚔️', 'تحدي صاحبك'], ['profile', '/profile.html', '👤', 'ملفي']];
  const link = ([id, href, icon, label], withIcon) => {
    const a = el('a', { href });
    if (id === page) a.setAttribute('aria-current', 'page');
    if (withIcon) a.append(el('span', { textContent: icon }));
    a.append(label);
    return a;
  };
  const account = el('button', { type: 'button', className: 'btn', id: 'accountBtn', textContent: 'تسجيل الدخول', onclick: openLogin });
  const logo = el('a', { href: '/', className: 'logo' }, el('img', { src: '/icons/icon.svg', alt: '' }), 'RASHDY GAMES');
  document.body.prepend(el('header', { className: 'wrap top' }, logo, el('nav', { className: 'nav' }, ...links.map(l => link(l)), account)));
  document.body.append(el('nav', { className: 'tabs-bottom' }, ...links.map(l => link(l, true))));

  const dialog = el('dialog', { id: 'authDialog' });
  dialog.innerHTML = `
    <div class="dlg-head"><h2 id="authTitle">حسابك</h2><button type="button" class="btn" id="authClose" aria-label="إغلاق">✕</button></div>
    <div id="signedOut">
      <button type="button" class="btn block" id="googleBtn">المتابعة باستخدام Google</button>
      <form id="authForm">
        <label class="field">البريد الإلكتروني<input id="authEmail" type="email" autocomplete="email" required dir="ltr"></label>
        <label class="field">كلمة المرور<input id="authPassword" type="password" autocomplete="current-password" minlength="6" required dir="ltr"></label>
        <label class="field" id="nameField" hidden>اسمك في الألعاب<input id="authName" maxlength="40" autocomplete="nickname"></label>
        <button class="btn primary block" id="authSubmit">تسجيل الدخول</button>
      </form>
      <button type="button" class="btn block" id="modeBtn" style="margin-top:8px">ما عنديش حساب</button>
    </div>
    <div id="signedIn" hidden>
      <p id="whoami" class="muted"></p>
      <div class="actions"><a class="btn primary" href="/profile.html">ملفي</a><a class="btn" id="adminLink" href="/admin.html" hidden>الإدارة</a><button type="button" class="btn" id="signoutBtn">تسجيل الخروج</button></div>
    </div>
    <p class="status" id="authStatus" role="status"></p>`;
  document.body.append(dialog);

  let signup = false;
  async function refresh() {
    try {
      const user = await currentUser();
      $('signedOut').hidden = !!user;
      $('signedIn').hidden = !user;
      account.textContent = user ? 'حسابي' : 'تسجيل الدخول';
      if (user) {
        $('whoami').textContent = user.email || '';
        $('adminLink').hidden = !(await (await window.RashdyDBReady).isAdmin());
      }
      window.rashdyUser = user;
      window.dispatchEvent(new CustomEvent('rashdy:user', { detail: user }));
    } catch (_) { account.textContent = 'تسجيل الدخول'; }
  }
  async function run(fn) {
    setStatus('authStatus', 'جاري الاتصال...');
    try { await fn(await window.RashdyDBReady); } catch (e) { setStatus('authStatus', e.message || 'حصل خطأ', 'error'); }
  }
  $('authClose').onclick = () => dialog.close();
  $('modeBtn').onclick = () => {
    signup = !signup;
    $('nameField').hidden = !signup;
    $('authName').required = signup;
    $('authSubmit').textContent = signup ? 'إنشاء الحساب' : 'تسجيل الدخول';
    $('modeBtn').textContent = signup ? 'عندي حساب' : 'ما عنديش حساب';
  };
  $('googleBtn').onclick = () => run(db => db.signInWithGoogle());
  $('authForm').onsubmit = e => {
    e.preventDefault();
    run(async db => {
      const email = $('authEmail').value.trim(), pass = $('authPassword').value;
      if (signup) {
        const r = await db.signUp(email, pass, $('authName').value.trim());
        if (!r.session) { setStatus('authStatus', 'راجع بريدك لتأكيد الحساب ثم سجّل الدخول', 'ok'); return; }
        await db.ensureProfile();
      } else await db.signIn(email, pass);
      setStatus('authStatus', '');
      dialog.close();
      await refresh();
    });
  };
  $('signoutBtn').onclick = () => run(async db => { await db.signOut(); setStatus('authStatus', ''); dialog.close(); await refresh(); });
  window.RashdyDBReady.then(refresh).catch(() => {});
  const q = new URLSearchParams(location.search);
  if (q.has('login') || q.has('openLogin')) openLogin();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
