/* Connects a game to the platform: top bar, XP, cloud stats and friend challenges */
(function () {
  'use strict';
  var key = location.pathname.split('/').pop().replace('.html', '');
  var G = {
    dobak: { slug: 'football', name: 'يا دوبك', save: 'yaDobakStats_v2', start: '[onclick^="startNewGame"]',
      pick: ['#size5Btn', '#modeAI', '#diffMedium', '#timer0'], lock: '#size5Btn,#size11Btn,#modeAI,#modePVP,#diffEasy,#diffMedium,#diffHard,#timer0,#timer15,#timer30' },
    deal: { slug: 'deal-or-no-deal', name: 'Deal or No Deal', save: 'dond_save_v1', start: '#btn-start-game,[onclick*="__startGame"]',
      pick: ['#fmt-five', '#mode-ai'], lock: '#fmt-full,#fmt-five,#mode-ai,#mode-local,#mode-online,#btn-resume' },
    spywar: { slug: 'spy-war', name: 'حرب الجواسيس', save: null, start: '#startChallengeBtn,#playAgainSameBtn',
      pick: ['#modeAiBtn', '#squad10Btn', '[data-ambiguity="HIGH"]', '[data-pool="MIXED"]'], lock: '.mode-option-btn,.squad-size-btn,.ambiguity-btn,.pool-btn' }
  }[key];
  if (!G) return;
  var room = new URLSearchParams(location.search).get('room');
  if (window.RashdyDBReady) window.RashdyDBReady.catch(function () {}); // games keep working offline

  /* Friend challenge: both players get the same random sequence at kick-off */
  if (room) {
    var seed = 2166136261;
    for (var i = 0; i < room.length; i++) seed = Math.imul(seed ^ room.charCodeAt(i), 16777619);
    var a = seed;
    Math.random = function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest(G.start)) a = seed; }, true);
  }

  var STATS = 'rashdy_stats_' + key;
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function account() {
    if (!window.RashdyDBReady) return Promise.reject(new Error('الاتصال غير متاح'));
    return window.RashdyDBReady.then(function (db) {
      return db.getSession().then(function (s) { return { db: db, user: s && !s.user.is_anonymous ? s.user : null }; });
    });
  }
  function gameId(db) {
    return db.getGames().then(function (list) { var g = list.find(function (x) { return x.slug === G.slug; }); return g && g.id; });
  }

  var note;
  function say(text, action) {
    if (!note) return;
    note.hidden = false;
    note.textContent = text;
    if (action) {
      var b = document.createElement(action.href ? 'a' : 'button');
      b.textContent = action.label;
      if (action.href) b.href = action.href; else b.onclick = action.run;
      note.appendChild(b);
    }
  }

  function sendRoomScore(score) {
    say('⏳ جاري إرسال نتيجتك لصاحبك...');
    account().then(function (x) { return x.db.submitRoomScore(room, score); }).then(function (ok) {
      say(ok ? '✅ نتيجتك: ' + score + ' نقطة' : 'نتيجتك الأولى هي المحسوبة في التحدي', { label: 'شوف النتيجة', href: '/friends.html' });
    }).catch(function () { say('تعذر إرسال النتيجة', { label: 'حاول تاني', run: function () { sendRoomScore(score); } }); });
  }

  window.rashdyMatchEnd = function (m) {
    var s = read(STATS) || { played: 0, win: 0, draw: 0, loss: 0 };
    s.played++; s[m.result]++;
    write(STATS, s);
    var diff = Math.max(-9, Math.min(9, m.gf - m.ga));
    var score = { win: 1000, draw: 500, loss: 100 }[m.result] + (diff + 9) * 20 + Math.min(m.gf, 20) * 5;
    if (room) sendRoomScore(score);
    account().then(function (x) {
      if (!x.user) { if (!room) say('سجّل دخولك عشان ماتشاتك تتحسب نقاط', { label: 'دخول', href: '/?login=1' }); return; }
      return x.db.submitMatch(G.slug, m.result).then(function (r) {
        if (!room) say(r.amount ? '⭐ كسبت ' + r.amount + ' XP' : (r.limited === 'daily' ? 'وصلت حد نقاط النهارده' : 'استنى شوية بين الماتشات عشان النقاط تتحسب'), { label: 'ملفي', href: '/profile.html' });
        return gameId(x.db).then(function (id) { if (id) return x.db.saveCloud(id, { stats: s, game: G.save ? read(G.save) : null }, 'default', 'web-' + key); });
      });
    }).catch(function () { if (!room) say('النقاط ما اتسجلتش، اتأكد من الإنترنت'); });
  };

  function restore() {
    account().then(function (x) {
      if (!x.user) return;
      return gameId(x.db).then(function (id) { return id && x.db.loadCloud(id); }).then(function (row) {
        var d = row && row.save_data;
        if (!d) return;
        var local = read(STATS);
        if (d.stats && (!local || d.stats.played > local.played)) write(STATS, d.stats);
        if (G.save && d.game && !read(G.save)) write(G.save, d.game);
      });
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.createElement('div');
    bar.className = 'rg-bar';
    var back = document.createElement('a');
    back.href = room ? '/friends.html' : '/';
    back.textContent = room ? '→ التحدي' : '→ الألعاب';
    var title = document.createElement('strong');
    title.textContent = (room ? '⚔️ ' : '') + G.name;
    bar.append(back, title);
    note = document.createElement('div');
    note.className = 'rg-note';
    note.setAttribute('role', 'status');
    note.hidden = true;
    document.body.prepend(bar);
    document.body.append(note);
    restore();
  });

  window.addEventListener('load', function () {
    if (!room) return;
    G.pick.forEach(function (sel) { var b = document.querySelector(sel); if (b) b.click(); });
    document.querySelectorAll(G.lock).forEach(function (b) { b.disabled = true; b.classList.add('rg-locked'); });
    say('⚔️ تحدي صاحبك: الإعدادات موحدة، وأول ماتش تخلصه هو المحسوب');
  });
})();
