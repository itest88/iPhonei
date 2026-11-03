/* IPTV Player – UI controller. ES5 only (Tizen 5.5 browser). */
(function () {
  'use strict';

  var VISIBLE_ROWS = 11;
  var MAX_URL_LENGTH = 2000;

  // On-screen keyboard (for typing the playlist URL with the TV remote).
  var KB_ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ':'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', '/', '.', '-'],
    ['_', '?', '&', '=', '%', '~', '@', '+', '#', 'BS'],
    ['SAVE', 'CLEAR', 'BACK']
  ];
  var KB_LABELS = { BS: '⌫', SAVE: 'حفظ', CLEAR: 'مسح', BACK: 'رجوع' };
  var KB_WIDE = { SAVE: true, CLEAR: true, BACK: true };

  var S = {
    channels: [],
    groups: [],        // [{ name, items }]; groups[0] is "all channels"
    view: 'live',      // 'live' | 'settings' | 'fullscreen'
    focus: 'groups',   // 'menu' | 'groups' | 'channels'
    menuIdx: 0,
    groupIdx: 0,
    chanIdx: 0,
    zap: null,         // list the current playback belongs to
    zapIdx: -1,        // index of the playing channel inside S.zap
    playing: false,
    draft: '',
    kbRow: 0,
    kbCol: 0,
    numBuf: '',
    numTimer: null,
    osdTimer: null,
    toastTimer: null
  };

  var el = {};
  var kbKeys = [];

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  // ---------- init ----------

  function init() {
    el.menuBtns = document.querySelectorAll('.menu-btn');
    el.live = $('live');
    el.settings = $('settings');
    el.groups = $('groups');
    el.channels = $('channels');
    el.chanCount = $('chan-count');
    el.playerArea = $('player-area');
    el.nowNum = $('now-num');
    el.nowName = $('now-name');
    el.nowGroup = $('now-group');
    el.urlBox = $('url-box');
    el.status = $('status');
    el.kb = $('kb');
    el.osd = $('osd');
    el.toast = $('toast');
    el.loading = $('loading');
    el.clock = $('clock');

    Player.init(el.playerArea, onPlayerEvent);
    Keys.register();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stopPlayback(); }
    });

    tick();
    setInterval(tick, 1000);

    renderKeyboard();
    S.draft = Store.get('playlistUrl', '');
    renderUrl();
    renderLists();
    renderNow();

    if (S.draft) {
      loadPlaylist(S.draft);
    } else {
      showView('settings');
      setStatus('أدخل رابط قائمة M3U ثم اختر "حفظ"');
    }
  }

  // ---------- views & rendering ----------

  function showView(name) {
    S.view = name;
    el.live.classList.toggle('hidden', name === 'settings');
    el.settings.classList.toggle('hidden', name !== 'settings');
    document.body.className = name === 'fullscreen' ? 'fs' : '';
    renderMenu();
  }

  function renderMenu() {
    for (var i = 0; i < el.menuBtns.length; i++) {
      var btn = el.menuBtns[i];
      var idx = parseInt(btn.getAttribute('data-idx'), 10);
      var isActive = (idx === 0 && S.view !== 'settings') || (idx === 1 && S.view === 'settings');
      btn.classList.toggle('active', isActive);
      btn.classList.toggle('focused', S.focus === 'menu' && S.menuIdx === idx);
    }
  }

  function visibleList() {
    var group = S.groups[S.groupIdx];
    return group ? group.items : [];
  }

  // The list the current playback belongs to (or the visible list when nothing plays).
  function currentPlayList() {
    return S.playing && S.zap ? S.zap : visibleList();
  }

  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  // Renders a window of VISIBLE_ROWS rows around the focused index (keeps the DOM small).
  function renderWindow(container, count, focusIdx, hasFocus, activeIdx, emptyText, makeRow) {
    container.innerHTML = '';
    if (!count) {
      container.appendChild(makeEl('div', 'empty', emptyText));
      return;
    }
    var start = Math.max(0, Math.min(focusIdx - Math.floor(VISIBLE_ROWS / 2), count - VISIBLE_ROWS));
    var end = Math.min(count, start + VISIBLE_ROWS);
    for (var i = start; i < end; i++) {
      var row = makeRow(i);
      if (i === focusIdx && hasFocus) { row.classList.add('focused'); }
      if (i === activeIdx) { row.classList.add('active'); }
      container.appendChild(row);
    }
  }

  function renderLists() {
    renderMenu();
    var list = visibleList();

    renderWindow(el.groups, S.groups.length, S.groupIdx, S.focus === 'groups', -1,
      'لا توجد تصنيفات',
      function (i) {
        var group = S.groups[i];
        var row = makeEl('div', 'row');
        row.appendChild(makeEl('span', 'name', group.name));
        row.appendChild(makeEl('span', 'badge', String(group.items.length)));
        return row;
      });

    var playingIdx = (S.playing && S.zap === list) ? S.zapIdx : -1;
    renderWindow(el.channels, list.length, S.chanIdx, S.focus === 'channels', playingIdx,
      'أضف رابط قائمة M3U من الإعدادات',
      function (i) {
        var row = makeEl('div', 'row');
        row.appendChild(makeEl('span', 'num', String(i + 1)));
        row.appendChild(makeEl('span', 'name', list[i].name));
        return row;
      });

    el.chanCount.textContent = list.length ? '(' + list.length + ')' : '';
  }

  function renderNow() {
    var ch = S.playing && S.zap ? S.zap[S.zapIdx] : null;
    el.playerArea.className = ch ? 'playing' : 'idle';
    el.nowNum.textContent = ch ? String(S.zapIdx + 1) : '';
    el.nowName.textContent = ch ? ch.name : 'لا توجد قناة قيد التشغيل';
    el.nowGroup.textContent = ch ? ch.group : '';
  }

  function renderKeyboard() {
    el.kb.innerHTML = '';
    kbKeys = [];
    for (var r = 0; r < KB_ROWS.length; r++) {
      var rowEl = makeEl('div', 'kb-row');
      kbKeys[r] = [];
      for (var c = 0; c < KB_ROWS[r].length; c++) {
        var token = KB_ROWS[r][c];
        var btn = makeEl('button', 'kb-key' + (KB_WIDE[token] ? ' wide' : ''), KB_LABELS[token] || token);
        btn.setAttribute('tabindex', '-1');
        rowEl.appendChild(btn);
        kbKeys[r][c] = btn;
      }
      el.kb.appendChild(rowEl);
    }
    updateKbFocus();
  }

  function updateKbFocus() {
    for (var r = 0; r < kbKeys.length; r++) {
      for (var c = 0; c < kbKeys[r].length; c++) {
        kbKeys[r][c].classList.toggle('focused', r === S.kbRow && c === S.kbCol);
      }
    }
  }

  function renderUrl() {
    el.urlBox.textContent = S.draft ? S.draft + '|' : 'أدخل الرابط هنا';
  }

  function setStatus(msg) {
    el.status.textContent = msg;
  }

  function tick() {
    var d = new Date();
    el.clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + '   ' +
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // ---------- overlays ----------

  function showOsd(msg, sticky) {
    el.osd.textContent = msg;
    el.osd.classList.remove('hidden');
    clearTimeout(S.osdTimer);
    if (!sticky) {
      S.osdTimer = setTimeout(hideOsd, 3000);
    }
  }

  function hideOsd() {
    el.osd.classList.add('hidden');
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { el.toast.classList.add('hidden'); }, 2500);
  }

  // ---------- playlist loading ----------

  function buildGroups() {
    var index = {};
    var groups = [{ name: 'الكل', items: S.channels }];
    for (var i = 0; i < S.channels.length; i++) {
      var ch = S.channels[i];
      var key = 'g:' + ch.group;
      if (!index.hasOwnProperty(key)) {
        index[key] = { name: ch.group, items: [] };
        groups.push(index[key]);
      }
      index[key].items.push(ch);
    }
    S.groups = groups;
  }

  function loadPlaylist(url) {
    stopPlayback();
    el.loading.classList.remove('hidden');
    setStatus('جارٍ تحميل القائمة...');

    var xhr = new XMLHttpRequest();
    try {
      xhr.open('GET', url, true);
      xhr.timeout = 60000;
    } catch (e) {
      el.loading.classList.add('hidden');
      setStatus('رابط غير صالح');
      return;
    }

    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) { return; }
      el.loading.classList.add('hidden');

      if (xhr.status === 0) {
        return failLoad('تعذر الاتصال بالرابط. تحقق من الشبكة والعنوان.');
      }
      if (xhr.status < 200 || xhr.status >= 300 || !xhr.responseText) {
        return failLoad('تعذر تحميل القائمة (رمز الحالة: ' + xhr.status + ')');
      }

      var list = M3U.parse(xhr.responseText);
      if (!list.length) {
        return failLoad('لم يتم العثور على قنوات في هذه القائمة');
      }

      S.channels = list;
      buildGroups();
      S.groupIdx = 0;
      S.chanIdx = 0;
      S.focus = 'groups';
      Store.set('playlistUrl', url);
      S.draft = url;
      renderUrl();
      setStatus('تم تحميل ' + list.length + ' قناة');
      showView('live');
      renderLists();
      renderNow();
    };

    xhr.send();
  }

  function failLoad(msg) {
    setStatus(msg);
    showView('settings');
  }

  // ---------- playback ----------

  function playerRect() {
    if (S.view === 'fullscreen') {
      return { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    }
    var r = el.playerArea.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  }

  function playAt(list, idx) {
    var ch = list[idx];
    if (!ch) { return; }
    S.zap = list;
    S.zapIdx = idx;
    S.playing = true;
    Player.play(ch.url, playerRect());
    renderLists();
    renderNow();
    if (S.view === 'fullscreen') {
      showOsd((idx + 1) + '  ' + ch.name);
    }
  }

  function stopPlayback() {
    Player.stop();
    S.playing = false;
    hideOsd();
    renderNow();
    renderLists();
  }

  function togglePause() {
    if (!S.playing) { return; }
    var paused = Player.togglePause();
    showOsd(paused ? 'إيقاف مؤقت' : 'تشغيل', false);
  }

  // Step to the previous/next channel in the current list, wrapping around.
  function zapBy(delta) {
    var list = currentPlayList();
    if (!list.length) { return; }
    var base = S.playing ? S.zapIdx : S.chanIdx;
    var next = (base + delta + list.length) % list.length;
    if (list === visibleList()) { S.chanIdx = next; }
    playAt(list, next);
  }

  function numberKey(digit) {
    S.numBuf = (S.numBuf.length >= 4 ? '' : S.numBuf) + digit;
    showOsd('القناة ' + S.numBuf, true);
    clearTimeout(S.numTimer);
    S.numTimer = setTimeout(commitNumber, 1200);
  }

  function commitNumber() {
    var n = parseInt(S.numBuf, 10);
    S.numBuf = '';
    var list = currentPlayList();
    if (!(n >= 1 && n <= list.length)) {
      hideOsd();
      showToast('لا توجد قناة بهذا الرقم');
      return;
    }
    if (list === visibleList()) { S.chanIdx = n - 1; }
    playAt(list, n - 1);
  }

  function enterFullscreen() {
    if (!S.playing) { return; }
    showView('fullscreen');
    Player.setRect(playerRect());
    showOsd((S.zapIdx + 1) + '  ' + S.zap[S.zapIdx].name);
  }

  function exitFullscreen() {
    showView('live');
    Player.setRect(playerRect());
    renderLists();
    renderNow();
  }

  function openSettings() {
    stopPlayback();
    showView('settings');
    renderUrl();
    updateKbFocus();
  }

  function exitApp() {
    stopPlayback();
    try {
      if (window.tizen && window.tizen.application) {
        window.tizen.application.getCurrentApplication().exit();
      }
    } catch (e) { /* not running on a TV */ }
  }

  function onPlayerEvent(type, arg) {
    if (type === 'buffering') {
      if (arg) { showOsd('جارٍ التخزين المؤقت...', true); } else { hideOsd(); }
    } else if (type === 'error') {
      S.playing = false;
      Player.stop();
      hideOsd();
      if (S.view === 'fullscreen') { exitFullscreen(); }
      renderNow();
      renderLists();
      showToast('تعذر تشغيل هذه القناة');
    } else if (type === 'ended') {
      S.playing = false;
      renderNow();
      renderLists();
      showToast('انتهى البث');
    }
  }

  // ---------- live view navigation ----------

  function setMenu(idx) {
    S.menuIdx = clamp(idx, 0, 1);
    renderMenu();
  }

  function setFocus(focus) {
    S.focus = focus;
    renderLists();
  }

  function moveVertical(delta) {
    if (S.focus === 'menu') {
      if (delta > 0) { setFocus('groups'); }
      return;
    }
    if (S.focus === 'groups') {
      if (delta < 0 && S.groupIdx === 0) { setFocus('menu'); return; }
      S.groupIdx = clamp(S.groupIdx + delta, 0, S.groups.length - 1);
      S.chanIdx = 0;
      renderLists();
    } else if (S.focus === 'channels') {
      S.chanIdx = clamp(S.chanIdx + delta, 0, visibleList().length - 1);
      renderLists();
    }
  }

  function activate() {
    if (S.focus === 'menu') {
      if (S.menuIdx === 0) { showView('live'); renderLists(); } else { openSettings(); }
    } else if (S.focus === 'groups') {
      setFocus('channels');
    } else if (S.focus === 'channels') {
      var list = visibleList();
      if (!list.length) { return; }
      // Enter on the channel that is already playing goes fullscreen.
      if (S.playing && S.zap === list && S.zapIdx === S.chanIdx) {
        enterFullscreen();
      } else {
        playAt(list, S.chanIdx);
      }
    }
  }

  // ---------- settings (on-screen keyboard) ----------

  function kbPress(token) {
    if (token === 'BS') {
      S.draft = S.draft.slice(0, -1);
    } else if (token === 'CLEAR') {
      S.draft = '';
    } else if (token === 'SAVE') {
      saveDraft();
      return;
    } else if (token === 'BACK') {
      showView('live');
      return;
    } else if (S.draft.length < MAX_URL_LENGTH) {
      S.draft += token;
    }
    renderUrl();
  }

  function saveDraft() {
    var url = S.draft.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setStatus('يجب أن يبدأ الرابط بـ http:// أو https://');
      return;
    }
    S.draft = url;
    renderUrl();
    loadPlaylist(url);
  }

  // ---------- key dispatch ----------

  function onKeyDown(e) {
    var code = e.keyCode || e.which;
    e.preventDefault();

    if (S.view === 'settings') {
      keySettings(code);
    } else if (S.view === 'fullscreen') {
      keyFullscreen(code);
    } else {
      keyLive(code);
    }
  }

  function keyLive(code) {
    switch (code) {
      case KEY.UP: moveVertical(-1); return;
      case KEY.DOWN: moveVertical(1); return;
      case KEY.LEFT:
        if (S.focus === 'menu') { setMenu(S.menuIdx - 1); }
        else if (S.focus === 'channels') { setFocus('groups'); }
        return;
      case KEY.RIGHT:
        if (S.focus === 'menu') { setMenu(S.menuIdx + 1); }
        else if (S.focus === 'groups') { setFocus('channels'); }
        return;
      case KEY.ENTER: activate(); return;
      case KEY.BACK:
      case KEY.EXIT: exitApp(); return;
      case KEY.CH_UP: zapBy(1); return;
      case KEY.CH_DOWN: zapBy(-1); return;
      case KEY.PLAY:
      case KEY.PAUSE:
      case KEY.PLAY_PAUSE: togglePause(); return;
      case KEY.STOP: stopPlayback(); return;
    }
    var digit = Keys.digitOf(code);
    if (digit >= 0) { numberKey(digit); }
  }

  function keyFullscreen(code) {
    switch (code) {
      case KEY.UP:
      case KEY.CH_UP: zapBy(1); return;
      case KEY.DOWN:
      case KEY.CH_DOWN: zapBy(-1); return;
      case KEY.ENTER:
      case KEY.BACK:
      case KEY.EXIT: exitFullscreen(); return;
      case KEY.PLAY:
      case KEY.PAUSE:
      case KEY.PLAY_PAUSE: togglePause(); return;
      case KEY.STOP: stopPlayback(); exitFullscreen(); return;
    }
    var digit = Keys.digitOf(code);
    if (digit >= 0) { numberKey(digit); }
  }

  function keySettings(code) {
    switch (code) {
      case KEY.LEFT:
        S.kbCol = clamp(S.kbCol - 1, 0, KB_ROWS[S.kbRow].length - 1);
        break;
      case KEY.RIGHT:
        S.kbCol = clamp(S.kbCol + 1, 0, KB_ROWS[S.kbRow].length - 1);
        break;
      case KEY.UP:
        S.kbRow = clamp(S.kbRow - 1, 0, KB_ROWS.length - 1);
        S.kbCol = clamp(S.kbCol, 0, KB_ROWS[S.kbRow].length - 1);
        break;
      case KEY.DOWN:
        S.kbRow = clamp(S.kbRow + 1, 0, KB_ROWS.length - 1);
        S.kbCol = clamp(S.kbCol, 0, KB_ROWS[S.kbRow].length - 1);
        break;
      case KEY.ENTER:
        kbPress(KB_ROWS[S.kbRow][S.kbCol]);
        break;
      case KEY.BACK:
      case KEY.EXIT:
        showView('live');
        renderLists();
        break;
      default:
        var digit = Keys.digitOf(code);
        if (digit >= 0) { kbPress(String(digit)); }
    }
    updateKbFocus();
  }

  // ---------- start ----------

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
