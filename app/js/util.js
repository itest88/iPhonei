/* iPTVKSA - shared helpers (ES5 for older Tizen TVs) */
var U = {};

U.$ = function (sel, root) { return (root || document).querySelector(sel); };
U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
U.el = function (tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
U.clear = function (e) { while (e.firstChild) e.removeChild(e.firstChild); return e; };
U.each = function (arr, fn) { for (var i = 0; i < arr.length; i++) fn(arr[i], i); };

U.store = {
  get: function (k, d) {
    try { var v = localStorage.getItem('iptvksa.' + k); return v == null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set: function (k, v) {
    try { localStorage.setItem('iptvksa.' + k, JSON.stringify(v)); } catch (e) { }
  }
};

/* XHR GET -> cb(err, text). Tizen web apps may load cross-origin when <access origin="*"> is set. */
U.get = function (url, cb, timeout) {
  var x = new XMLHttpRequest(), done = false;
  function fin(err, txt) { if (done) return; done = true; cb(err, txt); }
  x.open('GET', url, true);
  x.timeout = timeout || 45000;
  x.onreadystatechange = function () {
    if (x.readyState !== 4) return;
    if (x.status >= 200 && x.status < 300) fin(null, x.responseText);
    else fin(new Error('HTTP ' + x.status));
  };
  x.ontimeout = function () { fin(new Error('timeout')); };
  x.onerror = function () { fin(new Error('network')); };
  try { x.send(); } catch (e) { fin(e); }
};
U.getJSON = function (url, cb, timeout) {
  U.get(url, function (err, txt) {
    if (err) return cb(err);
    var j;
    try { j = JSON.parse(txt); } catch (e) { return cb(new Error('bad json')); }
    cb(null, j);
  }, timeout);
};

U.b64 = function (s) {
  if (!s) return '';
  try { return decodeURIComponent(escape(atob(s))); } catch (e) { return s; }
};
U.pad = function (n) { return (n < 10 ? '0' : '') + n; };
U.hhmm = function (d) { return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
U.fmtTime = function (sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ':' + U.pad(m) : m) + ':' + U.pad(s);
};
/* keep times / numbers left-to-right inside Arabic text */
U.ltr = function (s) { return '\u202A' + s + '\u202C'; };
U.norm = function (s) { return (s || '').toLowerCase(); };

var toastTimer;
U.toast = function (msg) {
  var t = U.$('#toast');
  t.textContent = msg;
  t.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.className = ''; }, 2600);
};
U.loading = function (on, msg) {
  var l = U.$('#loading');
  l.style.display = on ? 'flex' : 'none';
  U.$('#loading-msg').textContent = msg || T('loading');
};

/* Lazily render a long list in batches so big playlists stay fast on TV hardware. */
U.Lazy = function (container, items, render, batch) {
  this.c = container; this.items = items; this.render = render;
  this.batch = batch || 60; this.n = 0;
  this.more();
};
U.Lazy.prototype.more = function () {
  var end = Math.min(this.items.length, this.n + this.batch), frag = document.createDocumentFragment();
  for (var i = this.n; i < end; i++) frag.appendChild(this.render(this.items[i], i));
  this.c.appendChild(frag);
  this.n = end;
  return end;
};

/* Remote control key codes (Samsung Tizen) + keyboard fallbacks for browser testing */
var K = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13,
  BACK: 10009, ESC: 27, BACKSPACE: 8,
  CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34,
  PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, FF: 417, RW: 412,
  RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, INFO: 457,
  DONE: 65376, CANCEL: 65385
};
K.isBack = function (c) { return c === K.BACK || c === K.ESC || c === K.BACKSPACE; };

K.register = function () {
  try {
    var keys = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
      'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'ChannelUp', 'ChannelDown', 'Info',
      '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    for (var i = 0; i < keys.length; i++) {
      try { tizen.tvinputdevice.registerKey(keys[i]); } catch (e) { }
    }
  } catch (e) { }
};
