(function () {
  'use strict';

  var STORE_KEY = 'iptv.playlistUrl';
  // Samsung remote / browser key codes. Back on Tizen is 10009.
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, ESC: 27, BACK: 10009, PLAY_PAUSE: 10252 };

  function $(id) { return document.getElementById(id); }

  var ui = {
    home: $('home'),
    cats: $('cats'),
    grid: $('grid'),
    meta: $('meta'),
    setup: $('setup'),
    urlText: $('urlText'),
    kb: $('kb'),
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

  var channels = [];          // all channels from the playlist
  var cats = [];              // [{name, key|null, count}]; key null = "all"
  var catIndex = 0;           // active category
  var catFocus = 0;           // highlighted chip while navigating the category row
  var visible = [];           // real channel indices in the active category
  var homeArea = 'grid';      // 'cats' | 'grid'
  var mode = 'home';          // home | setup | watch | drawer
  var focus = 0;              // index in visible grid (last index = settings tile)
  var current = -1;           // real index of channel being played
  var drawerFocus = 0;
  var timers = {};

  // ---------- on-screen keyboard (Latin letters, digits, URL symbols) ----------
  var KB_CHARS = [
    '1234567890'.split(''),
    'qwertyuiop'.split(''),
    'asdfghjkl'.split(''),
    'zxcvbnm'.split(''),
    ':/.-_?=&%@+~#'.split('')
  ];
  var KB_ACTIONS = [
    { id: 'shift', label: 'ABC' },
    { id: 'http', label: 'http://' },
    { id: 'https', label: 'https://' },
    { id: 'bksp', label: '⌫ حذف' },
    { id: 'clear', label: 'مسح الكل' },
    { id: 'load', label: 'تحميل' }
  ];
  var ROWS = [];          // [[{t:'c', v}|{t:'a', id, label}]]
  var kbRow = 0, kbCol = 0;
  var shift = false;
  var urlValue = '';

  function buildRows() {
    ROWS = KB_CHARS.map(function (row) {
      return row.map(function (c) { return { t: 'c', v: c }; });
    });
    ROWS.push(KB_ACTIONS.map(function (a) { return { t: 'a', id: a.id, label: a.label }; }));
  }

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

  // ---------- categories (groups from the playlist) ----------
  function buildCats() {
    var counts = {}, order = [];
    channels.forEach(function (ch) {
      var key = ch.group || '';
      if (!counts.hasOwnProperty(key)) { counts[key] = 0; order.push(key); }
      counts[key]++;
    });
    cats = [{ name: 'الكل', key: null, count: channels.length }];
    order.forEach(function (key) {
      cats.push({ name: key || 'بدون تصنيف', key: key, count: counts[key] });
    });
    catIndex = 0;
    catFocus = 0;
  }

  function applyFilter() {
    var key = cats[catIndex] ? cats[catIndex].key : null;
    visible = [];
    channels.forEach(function (ch, i) {
      if (key === null || (ch.group || '') === key) visible.push(i);
    });
  }

  function renderCats() {
    ui.cats.innerHTML = '';
    cats.forEach(function (c, i) {
      var chip = el('button', 'chip' + (i === catIndex ? ' active' : ''), c.name + '  ' + c.count);
      chip.type = 'button';
      chip.addEventListener('click', function () { homeArea = 'cats'; catFocus = i; selectCat(i); });
      ui.cats.appendChild(chip);
    });
    paintCats();
  }

  function paintCats() {
    var kids = ui.cats.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('active', i === catIndex);
      kids[i].classList.toggle('focus', homeArea === 'cats' && i === catFocus);
    }
    if (homeArea === 'cats' && kids[catFocus]) kids[catFocus].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function selectCat(i) {
    catIndex = clamp(i, 0, cats.length - 1);
    applyFilter();
    focus = 0;
    renderCats();
    renderGrid();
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

    visible.forEach(function (realIdx, pos) {
      var ch = channels[realIdx];
      var card = el('div', 'card');
      card.appendChild(makeLogo(ch));
      card.appendChild(el('div', 'name', ch.name));
      card.appendChild(el('div', 'group', ch.group));
      card.addEventListener('click', function () { homeArea = 'grid'; focus = pos; paintGrid(); play(realIdx); });
      ui.grid.appendChild(card);
    });

    var settings = el('div', 'card settings');
    var logo = el('div', 'logo');
    logo.appendChild(el('span', 'initials', '⚙'));
    settings.appendChild(logo);
    settings.appendChild(el('div', 'name', 'الإعدادات'));
    settings.appendChild(el('div', 'group', 'رابط قائمة M3U'));
    settings.addEventListener('click', function () { homeArea = 'grid'; focus = visible.length; paintGrid(); activate(); });
    ui.grid.appendChild(settings);

    ui.meta.textContent = channels.length
      ? visible.length + ' من ' + channels.length + ' قناة'
      : 'لا توجد قنوات';
    focus = clamp(focus, 0, visible.length);
    paintGrid();
  }

  function paintGrid() {
    var kids = ui.grid.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('focus', homeArea === 'grid' && i === focus);
    }
    if (mode === 'home' && homeArea === 'grid' && kids[focus]) {
      kids[focus].scrollIntoView({ block: 'nearest' });
    }
  }

  function moveFocus(delta) {
    focus = clamp(focus + delta, 0, visible.length);
    paintGrid();
  }

  function activate() {
    if (focus === visible.length) openSetup();
    else play(visible[focus]);
  }

  // ---------- setup (URL entry with on-screen keyboard) ----------
  function renderUrl() {
    ui.urlText.textContent = urlValue;
  }

  function renderKb() {
    ui.kb.innerHTML = '';
    ROWS.forEach(function (row, r) {
      var line = el('div', 'kb-row');
      row.forEach(function (k, c) {
        var label, cls = 'key';
        if (k.t === 'c') {
          label = shift ? k.v.toUpperCase() : k.v;
        } else {
          label = k.label;
          cls += ' action';
          if (k.id === 'shift' && shift) cls += ' on';
        }
        var b = el('button', cls, label);
        b.type = 'button';
        b.addEventListener('click', function () { kbRow = r; kbCol = c; paintKb(); pressKey(); });
        line.appendChild(b);
      });
      ui.kb.appendChild(line);
    });
    paintKb();
  }

  function paintKb() {
    var rows = ui.kb.children;
    for (var r = 0; r < rows.length; r++) {
      var keys = rows[r].children;
      for (var c = 0; c < keys.length; c++) {
        keys[c].classList.toggle('kf', r === kbRow && c === kbCol);
      }
    }
  }

  function moveKb(dRow, dCol) {
    if (dRow) {
      kbRow = clamp(kbRow + dRow, 0, ROWS.length - 1);
      kbCol = clamp(kbCol, 0, ROWS[kbRow].length - 1);
    }
    if (dCol) {
      kbCol = clamp(kbCol + dCol, 0, ROWS[kbRow].length - 1);
    }
    paintKb();
  }

  function pressKey() {
    var k = ROWS[kbRow][kbCol];
    if (k.t === 'c') {
      urlValue += shift ? k.v.toUpperCase() : k.v;
      renderUrl();
      return;
    }
    switch (k.id) {
      case 'shift': shift = !shift; renderKb(); break;
      case 'http':  urlValue += 'http://'; renderUrl(); break;
      case 'https': urlValue += 'https://'; renderUrl(); break;
      case 'bksp':  urlValue = urlValue.slice(0, -1); renderUrl(); break;
      case 'clear': urlValue = ''; renderUrl(); break;
      case 'load':  submitUrl(); break;
    }
  }

  function submitUrl() {
    var url = urlValue.trim();
    if (!url) { ui.status.textContent = 'أدخل رابطاً أولاً'; return; }
    loadPlaylist(url);
  }

  function openSetup() {
    mode = 'setup';
    urlValue = store(STORE_KEY) || urlValue || window.IPTV_DEFAULT_URL || '';
    ui.status.textContent = '';
    if (urlValue) {
      // A URL is already filled in: put focus on the "load" key so one OK press loads it.
      kbRow = ROWS.length - 1;
      kbCol = KB_ACTIONS.map(function (a) { return a.id; }).indexOf('load');
    }
    renderUrl();
    renderKb();
    ui.setup.classList.remove('hidden');
  }

  function closeSetup() {
    ui.setup.classList.add('hidden');
    mode = 'home';
    paintCats();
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
        buildCats();
        applyFilter();
        homeArea = 'grid';
        renderCats();
        renderGrid();
        buildDrawer();
        closeSetup();
      })
      .catch(function (err) {
        ui.status.textContent = 'خطأ: ' + err.message;
      });
  }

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
    paintCats();
    paintGrid();
  }

  ui.player.addEventListener('waiting', function () { ui.spinner.classList.add('show'); });
  ui.player.addEventListener('playing', function () { ui.spinner.classList.remove('show'); });
  ui.player.addEventListener('canplay', function () { ui.spinner.classList.remove('show'); });
  ui.player.addEventListener('error', function () {
    ui.spinner.classList.remove('show');
    if (mode === 'watch' || mode === 'drawer') toast('تعذّر تشغيل هذه القناة');
  });

  // ---------- channel drawer (all channels, while watching) ----------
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

  // ---------- remote control / keyboard ----------
  function homeKeys(e, k) {
    var cols = gridColumns();
    if (homeArea === 'cats') {
      switch (k) {
        case KEY.LEFT:  catFocus = clamp(catFocus - 1, 0, cats.length - 1); paintCats(); break;
        case KEY.RIGHT: catFocus = clamp(catFocus + 1, 0, cats.length - 1); paintCats(); break;
        case KEY.DOWN:  homeArea = 'grid'; focus = clamp(focus, 0, visible.length); paintCats(); paintGrid(); break;
        case KEY.ENTER: selectCat(catFocus); homeArea = 'grid'; paintCats(); paintGrid(); break;
        case KEY.BACK:
        case KEY.ESC:   exitApp(); break;
        default: return false;
      }
      return true;
    }

    // grid area
    switch (k) {
      case KEY.LEFT:  moveFocus(-1); break;
      case KEY.RIGHT: moveFocus(1); break;
      case KEY.UP:
        if (focus < cols) {                       // top row: move up to the category row
          homeArea = 'cats';
          catFocus = catIndex;
          paintGrid();
          paintCats();
        } else {
          moveFocus(-cols);
        }
        break;
      case KEY.DOWN:  moveFocus(cols); break;
      case KEY.ENTER: activate(); break;
      case KEY.BACK:
      case KEY.ESC:   exitApp(); break;
      default: return false;
    }
    return true;
  }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;

    if (mode === 'setup') {
      if ((k === KEY.BACK || k === KEY.ESC) && channels.length) {
        e.preventDefault();
        closeSetup();
        return;
      }
      switch (k) {
        case KEY.LEFT:  moveKb(0, -1); break;
        case KEY.RIGHT: moveKb(0, 1); break;
        case KEY.UP:    moveKb(-1, 0); break;
        case KEY.DOWN:  moveKb(1, 0); break;
        case KEY.ENTER: pressKey(); break;
        default:
          // Physical keyboard support (USB keyboard or browser testing).
          if (e.key === 'Backspace') { urlValue = urlValue.slice(0, -1); renderUrl(); }
          else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { urlValue += e.key; renderUrl(); }
          else return;
      }
      e.preventDefault();
      return;
    }

    if (mode === 'home') {
      if (homeKeys(e, k)) e.preventDefault();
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
  buildRows();
  setInterval(tickClock, 1000);
  tickClock();
  renderCats();
  renderGrid();

  var saved = store(STORE_KEY);
  if (saved) {
    urlValue = saved;
    loadPlaylist(saved);
  } else {
    openSetup();
  }
})();
