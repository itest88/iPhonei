(function () {
  'use strict';

  var STORE_KEY = 'iptv.playlistUrl';
  // Samsung remote / browser key codes. Back on Tizen is 10009.
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, ESC: 27, BACK: 10009, PLAY_PAUSE: 10252 };

  function $(id) { return document.getElementById(id); }

  var ui = {
    home: $('home'),
    grid: $('grid'),
    meta: $('meta'),
    setup: $('setup'),
    setupForm: $('setupForm'),
    url: $('playlistUrl'),
    status: $('setupStatus'),
    closeSetup: $('closeSetup'),
    player: $('player'),
    watch: $('watch'),
    info: $('info'),
    infoName: $('infoName'),
    infoGroup: $('infoGroup'),
    drawer: $('drawer'),
    drawerList: $('drawerList'),
    toast: $('toast'),
    spinner: $('spinner')
  };

  var channels = [];
  var mode = 'home';          // home | setup | watch | drawer
  var focus = 0;              // index in home grid (last index = settings tile)
  var current = -1;           // index of channel being played
  var drawerFocus = 0;
  var timers = {};

  // ---------- helpers ----------
  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { /* storage may be unavailable */ }
    return null;
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function initials(name) {
    var t = (name || '').trim();
    return t ? t.charAt(0).toUpperCase() : '?';
  }

  function wrap(n) {
    var len = channels.length;
    return len ? (n + len) % len : 0;
  }

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  function gridColumns() {
    var cols = getComputedStyle(ui.grid).gridTemplateColumns || '';
    return cols.split(' ').filter(Boolean).length || 1;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function tickClock() {
    var d = new Date();
    var text = pad(d.getHours()) + ':' + pad(d.getMinutes());
    var nodes = document.querySelectorAll('[data-clock]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = text;
  }

  function toast(msg) {
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(timers.toast);
    timers.toast = setTimeout(function () { ui.toast.classList.remove('show'); }, 3000);
  }

  // ---------- home grid ----------
  function makeLogo(ch) {
    var box = el('div', 'logo');
    var fallback = function () {
      box.innerHTML = '';
      box.appendChild(el('span', 'initials', initials(ch.name)));
    };
    if (/^https?:\/\//i.test(ch.logo || '')) {
      var img = el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = fallback;
      img.src = ch.logo;
      box.appendChild(img);
    } else {
      fallback();
    }
    return box;
  }

  function renderGrid() {
    ui.grid.innerHTML = '';

    channels.forEach(function (ch, i) {
      var card = el('div', 'card');
      card.appendChild(makeLogo(ch));
      card.appendChild(el('div', 'name', ch.name));
      card.appendChild(el('div', 'group', ch.group));
      card.addEventListener('click', function () { focus = i; paintGrid(); activate(); });
      ui.grid.appendChild(card);
    });

    var settings = el('div', 'card settings');
    var logo = el('div', 'logo');
    logo.appendChild(el('span', 'initials', '⚙'));
    settings.appendChild(logo);
    settings.appendChild(el('div', 'name', 'الإعدادات'));
    settings.appendChild(el('div', 'group', 'رابط قائمة M3U'));
    settings.addEventListener('click', function () { focus = channels.length; paintGrid(); activate(); });
    ui.grid.appendChild(settings);

    ui.meta.textContent = channels.length ? channels.length + ' قناة' : 'لا توجد قنوات';
    focus = clamp(focus, 0, channels.length);
    paintGrid();
  }

  function paintGrid() {
    var kids = ui.grid.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('focus', i === focus);
    }
    if (mode === 'home' && kids[focus]) {
      kids[focus].scrollIntoView({ block: 'nearest' });
    }
  }

  function moveFocus(delta) {
    focus = clamp(focus + delta, 0, channels.length);
    paintGrid();
  }

  function activate() {
    if (focus === channels.length) openSetup();
    else play(focus);
  }

  // ---------- setup ----------
  function openSetup() {
    mode = 'setup';
    ui.url.value = store(STORE_KEY) || '';
    ui.status.textContent = '';
    ui.setup.classList.remove('hidden');
    setTimeout(function () { ui.url.focus(); }, 0);
  }

  function closeSetup() {
    ui.setup.classList.add('hidden');
    ui.url.blur();
    mode = 'home';
    paintGrid();
  }

  function loadPlaylist(url) {
    ui.status.textContent = 'جارٍ التحميل...';
    fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var list = parseM3U(text);
        if (!list.length) throw new Error('لا توجد قنوات في الملف');
        channels = list;
        focus = 0;
        store(STORE_KEY, url);
        renderGrid();
        buildDrawer();
        closeSetup();
      })
      .catch(function (err) {
        ui.status.textContent = 'خطأ: ' + err.message;
      });
  }

  ui.setupForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var url = ui.url.value.trim();
    if (url) loadPlaylist(url);
    else ui.status.textContent = 'أدخل رابطاً أولاً';
  });
  ui.closeSetup.addEventListener('click', function () { if (channels.length) closeSetup(); });

  // ---------- playback ----------
  function showInfo() {
    var ch = channels[current];
    if (!ch) return;
    ui.infoName.textContent = ch.name;
    ui.infoGroup.textContent = ch.group || ' ';
    ui.info.classList.add('show');
    clearTimeout(timers.info);
    timers.info = setTimeout(function () { ui.info.classList.remove('show'); }, 4000);
  }

  function play(index) {
    if (index < 0 || index >= channels.length) return;
    current = index;
    mode = 'watch';
    ui.home.classList.add('hidden');
    ui.setup.classList.add('hidden');
    ui.watch.classList.remove('hidden');
    ui.player.src = channels[index].url;
    var p = ui.player.play();
    if (p && p.catch) p.catch(function () { /* autoplay may be blocked; user can press play */ });
    showInfo();
  }

  function stopPlayback() {
    ui.player.pause();
    ui.player.removeAttribute('src');
    ui.player.load();
    ui.spinner.classList.remove('show');
  }

  function goHome() {
    stopPlayback();
    closeDrawer(true);
    ui.info.classList.remove('show');
    ui.watch.classList.add('hidden');
    ui.home.classList.remove('hidden');
    mode = 'home';
    paintGrid();
  }

  ui.player.addEventListener('waiting', function () { ui.spinner.classList.add('show'); });
  ui.player.addEventListener('playing', function () { ui.spinner.classList.remove('show'); });
  ui.player.addEventListener('canplay', function () { ui.spinner.classList.remove('show'); });
  ui.player.addEventListener('error', function () {
    ui.spinner.classList.remove('show');
    if (mode === 'watch' || mode === 'drawer') toast('تعذّر تشغيل هذه القناة');
  });

  // ---------- channel drawer ----------
  function buildDrawer() {
    ui.drawerList.innerHTML = '';
    channels.forEach(function (ch, i) {
      var item = el('div', 'item');
      item.appendChild(el('span', 'num', String(i + 1)));
      item.appendChild(el('span', 'txt', ch.name));
      item.addEventListener('click', function () { play(i); });
      ui.drawerList.appendChild(item);
    });
  }

  function paintDrawer(scroll) {
    var kids = ui.drawerList.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('focus', i === drawerFocus);
      kids[i].classList.toggle('playing', i === current);
    }
    if (scroll && kids[drawerFocus]) kids[drawerFocus].scrollIntoView({ block: 'center' });
  }

  function openDrawer() {
    mode = 'drawer';
    drawerFocus = current >= 0 ? current : 0;
    ui.info.classList.remove('show');
    ui.drawer.classList.add('open');
    paintDrawer(true);
  }

  function closeDrawer(silent) {
    ui.drawer.classList.remove('open');
    if (!silent && mode === 'drawer') mode = 'watch';
  }

  function togglePlayback() {
    if (ui.player.paused) ui.player.play().catch(function () {});
    else ui.player.pause();
  }

  function exitApp() {
    try { tizen.application.getCurrentApplication().exit(); } catch (e) { /* not on TV */ }
  }

  // ---------- remote control ----------
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;

    if (mode === 'setup') {
      if ((k === KEY.BACK || k === KEY.ESC) && channels.length) {
        e.preventDefault();
        closeSetup();
      }
      return; // let the input and buttons handle the rest
    }

    if (mode === 'home') {
      switch (k) {
        case KEY.LEFT:  moveFocus(-1); break;
        case KEY.RIGHT: moveFocus(1); break;
        case KEY.UP:    moveFocus(-gridColumns()); break;
        case KEY.DOWN:  moveFocus(gridColumns()); break;
        case KEY.ENTER: activate(); break;
        case KEY.BACK:
        case KEY.ESC:   exitApp(); break;
        default: return;
      }
      e.preventDefault();
      return;
    }

    if (mode === 'watch') {
      switch (k) {
        case KEY.UP:    play(wrap(current - 1)); break;   // channel down
        case KEY.DOWN:  play(wrap(current + 1)); break;   // channel up
        case KEY.ENTER: openDrawer(); break;
        case KEY.LEFT:
        case KEY.RIGHT: showInfo(); break;
        case KEY.PLAY_PAUSE: togglePlayback(); break;
        case KEY.BACK:
        case KEY.ESC:   goHome(); break;
        default: return;
      }
      e.preventDefault();
      return;
    }

    if (mode === 'drawer') {
      switch (k) {
        case KEY.UP:    drawerFocus = wrap(drawerFocus - 1); paintDrawer(true); break;
        case KEY.DOWN:  drawerFocus = wrap(drawerFocus + 1); paintDrawer(true); break;
        case KEY.ENTER: play(drawerFocus); closeDrawer(); break;
        case KEY.BACK:
        case KEY.ESC:   closeDrawer(); break;
        default: return;
      }
      e.preventDefault();
    }
  });

  // ---------- init ----------
  setInterval(tickClock, 1000);
  tickClock();
  renderGrid();

  var saved = store(STORE_KEY);
  if (saved) {
    ui.url.value = saved;
    loadPlaylist(saved);
  } else {
    openSetup();
  }
})();
