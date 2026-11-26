(function () {
  'use strict';

  const STORAGE_KEY = 'iptv.playlistUrl';
  const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, RETURN: 10009 };

  const els = {
    url: document.getElementById('playlistUrl'),
    load: document.getElementById('loadBtn'),
    status: document.getElementById('status'),
    list: document.getElementById('list'),
    player: document.getElementById('player'),
    osd: document.getElementById('osd')
  };

  let channels = [];
  let focusIndex = 0;
  let playingIndex = -1;
  let osdTimer = null;

  // Safe storage access (Tizen may restrict localStorage in some cases).
  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { /* ignore */ }
    return null;
  }

  function showOsd(text) {
    els.osd.textContent = text;
    els.osd.style.display = 'block';
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => { els.osd.style.display = 'none'; }, 2500);
  }

  function setStatus(text) { els.status.textContent = text; }

  async function loadPlaylist(url) {
    setStatus('جارٍ التحميل...');
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      channels = parseM3U(text);
      if (!channels.length) throw new Error('لم يتم العثور على قنوات في الملف');
      focusIndex = 0;
      playingIndex = -1;
      renderList();
      setStatus('عدد القنوات: ' + channels.length);
      store(STORAGE_KEY, url);
    } catch (err) {
      setStatus('خطأ: ' + err.message);
    }
  }

  function renderList() {
    els.list.innerHTML = '';
    let lastGroup = null;
    channels.forEach((ch, i) => {
      if (ch.group && ch.group !== lastGroup) {
        const g = document.createElement('div');
        g.className = 'group';
        g.textContent = ch.group;
        els.list.appendChild(g);
        lastGroup = ch.group;
      }
      const item = document.createElement('div');
      item.className = 'channel';
      item.dataset.index = i;
      item.textContent = ch.name;
      item.addEventListener('click', () => { focusIndex = i; play(i); });
      els.list.appendChild(item);
    });
    updateFocus();
  }

  function updateFocus() {
    const items = els.list.querySelectorAll('.channel');
    items.forEach((el) => {
      const i = Number(el.dataset.index);
      el.classList.toggle('focused', i === focusIndex);
      el.classList.toggle('playing', i === playingIndex);
    });
    const current = els.list.querySelector('.channel.focused');
    if (current) current.scrollIntoView({ block: 'nearest' });
  }

  function play(index) {
    if (index < 0 || index >= channels.length) return;
    playingIndex = index;
    const ch = channels[index];
    els.player.src = ch.url;
    els.player.play().catch(() => { /* autoplay may be blocked; user can press play */ });
    showOsd(ch.name);
    updateFocus();
  }

  function move(delta) {
    if (!channels.length) return;
    focusIndex = (focusIndex + delta + channels.length) % channels.length;
    updateFocus();
  }

  // Remote control keys. The Samsung Back key is 10009 (Tizen).
  document.addEventListener('keydown', (e) => {
    const sidebarActive = document.activeElement === els.url;
    if (sidebarActive) return; // let the text field handle input

    switch (e.keyCode) {
      case KEY.UP: move(-1); e.preventDefault(); break;
      case KEY.DOWN: move(1); e.preventDefault(); break;
      case KEY.ENTER: play(focusIndex); e.preventDefault(); break;
      case KEY.LEFT: case KEY.RIGHT: break;
      case KEY.BACK:
        if (window.tizen && tizen.application) {
          try { tizen.application.getCurrentApplication().exit(); } catch (err) { /* ignore */ }
        }
        e.preventDefault();
        break;
      default: break;
    }
  });

  els.load.addEventListener('click', () => {
    const url = els.url.value.trim();
    if (url) loadPlaylist(url);
  });

  // Restore last playlist URL (if any).
  const saved = store(STORAGE_KEY);
  if (saved) {
    els.url.value = saved;
    loadPlaylist(saved);
  }
})();
