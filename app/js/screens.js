/* iPTVKSA - screens */
var Screens = {};

var ICON = {
  live: '<svg viewBox="0 0 64 64"><rect x="6" y="14" width="52" height="34" rx="6" fill="none" stroke="currentColor" stroke-width="4"/><path d="M22 56h20M32 48v8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M27 23v16l13-8z" fill="currentColor"/><path d="M22 4l10 10 10-10" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  movie: '<svg viewBox="0 0 64 64"><rect x="8" y="10" width="48" height="44" rx="6" fill="none" stroke="currentColor" stroke-width="4"/><path d="M8 22h48M8 42h48M20 10v12M32 10v12M44 10v12M20 42v12M32 42v12M44 42v12" stroke="currentColor" stroke-width="4"/><path d="M28 27v10l9-5z" fill="currentColor"/></svg>',
  series: '<svg viewBox="0 0 64 64"><rect x="14" y="6" width="42" height="30" rx="5" fill="none" stroke="currentColor" stroke-width="4" opacity=".5"/><rect x="8" y="16" width="44" height="32" rx="5" fill="currentColor" opacity=".15"/><rect x="8" y="16" width="44" height="32" rx="5" fill="none" stroke="currentColor" stroke-width="4"/><path d="M26 25v14l12-7z" fill="currentColor"/><path d="M14 56h32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>',
  search: '<svg viewBox="0 0 64 64"><circle cx="28" cy="28" r="16" fill="none" stroke="currentColor" stroke-width="5"/><path d="M40 40l14 14" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>',
  list: '<svg viewBox="0 0 64 64"><path d="M10 16h32M10 30h32M10 44h20" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M44 38v18l14-9z" fill="currentColor"/></svg>',
  settings: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="9" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 6v9M32 49v9M6 32h9M49 32h9M13.6 13.6l6.4 6.4M44 44l6.4 6.4M13.6 50.4L20 44M44 20l6.4-6.4" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>',
  reload: '<svg viewBox="0 0 64 64"><path d="M50 30a18 18 0 1 1-6-13" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M46 6v13H33" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4L1.5 9.6 9 8.9z" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="12" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>'
};

/* ---------- shared UI pieces ---------- */
var DAYS = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};
function updateClocks() {
  var d = new Date(), t = U.hhmm(d), ds = DAYS[LANG][d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  U.each(U.$$('.clock'), function (c) { c.innerHTML = '<b>' + t + '</b><small>' + ds + '</small>'; });
}
setInterval(updateClocks, 15000);

function header(title, account) {
  var h = U.el('div', 'hdr');
  var logo = U.el('img', 'hdr-logo'); logo.src = 'img/logo.png'; h.appendChild(logo);
  if (title) { h.appendChild(U.el('div', 'hdr-sep')); h.appendChild(U.el('div', 'hdr-title', title)); }
  var r = U.el('div', 'hdr-right');
  if (account && Library.pl) {
    var acc = U.el('div', 'hdr-acc');
    acc.appendChild(U.el('b', null, Library.pl.name || ''));
    if (Library.account) {
      var exp = Library.account.exp_date;
      acc.appendChild(U.el('small', null, T('expires') + ': ' + (exp && exp !== 'null' ? new Date(exp * 1000).toLocaleDateString() : T('unlimited'))));
    }
    r.appendChild(acc);
  }
  r.appendChild(U.el('div', 'clock'));
  h.appendChild(r);
  setTimeout(updateClocks, 0);
  return h;
}

function hints(list) {
  var h = U.el('div', 'hints');
  U.each(list, function (x) {
    var s = U.el('span', 'hint');
    s.appendChild(U.el('i', 'key key-' + x[0]));
    s.appendChild(document.createTextNode(x[1]));
    h.appendChild(s);
  });
  return h;
}

function thumb(src, cls, name) {
  var w = U.el('div', cls);
  w.appendChild(U.el('span', 'fb', ((name || '?').replace(/^[^\w؀-ۿ]+/, '').charAt(0) || '?').toUpperCase()));
  if (src) {
    var i = new Image();
    i.onload = function () { w.appendChild(i); w.className += ' has-img'; };
    i.src = src;
  }
  return w;
}

function zone(cls, type, id) {
  var z = U.el('div', 'zone ' + (cls || ''));
  z.setAttribute('data-type', type || 'list');
  if (id) z.id = id;
  return z;
}

function emptyMsg(text) { return U.el('div', 'empty', text || T('empty')); }

function posterCard(it) {
  var c = U.el('div', 'poster f');
  var t = thumb(it.logo, 'pimg', it.name);
  if (it.rating && +it.rating > 0) t.appendChild(U.el('span', 'badge', '★ ' + (+it.rating).toFixed(1)));
  if (UserData.isFav(it)) { var s = U.el('span', 'fav'); s.innerHTML = ICON.star; t.appendChild(s); }
  if (it.pos && it.dur) {
    var bar = U.el('div', 'pbar'), fill = U.el('i');
    fill.style.width = Math.min(100, it.pos / it.dur * 100) + '%';
    bar.appendChild(fill); t.appendChild(bar);
  }
  c.appendChild(t);
  c.appendChild(U.el('div', 'ptitle', it.seriesName ? it.seriesName + ' · ' + it.name : it.name));
  return c;
}

function debounce(fn, ms) {
  var t;
  return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
}

function withPin(cb) {
  if (!U.store.get('parental', true) || App.unlocked) return cb();
  PinPad.open(T('enter_pin'), function (pin) {
    if (pin === U.store.get('pin', '0000')) { App.unlocked = true; PinPad.close(); cb(); }
    else { U.toast(T('wrong_pin')); PinPad.reset(); }
  });
}
function isLocked(cat) { return U.store.get('parental', true) && !App.unlocked && cat && !cat.special && Library.isAdult(cat); }

function openItem(it) {
  if (it.kind === 'live') App.show('player', { item: it, list: [it], index: 0, kind: 'live' });
  else if (it.kind === 'movie') App.show('details', { item: it });
  else if (it.kind === 'series') App.show('series', { item: it });
  else if (it.kind === 'episode') App.show('player', { item: it, list: [it], index: 0, kind: 'episode', start: UserData.getPos(it.url) });
}

/* ======================= HOME ======================= */
Screens.home = {
  open: function () { this.build(); },
  resume: function () { this.build(true); },
  build: function (keep) {
    var el = U.clear(this.el), self = this;
    el.appendChild(U.el('div', 'home-glow'));
    el.appendChild(header(null, true));

    var tiles = zone('home-tiles', 'row', 'home-tiles');
    tiles.setAttribute('data-down', 'home-actions');
    var defs = [['live', 'live', ICON.live], ['movie', 'movies', ICON.movie], ['series', 'series', ICON.series]];
    U.each(defs, function (d) {
      var t = U.el('div', 'tile f tile-' + d[0]);
      var ic = U.el('div', 'tile-icon'); ic.innerHTML = d[2];
      t.appendChild(ic);
      t.appendChild(U.el('div', 'tile-label', T(d[1])));
      tiles.appendChild(t);
    });
    tiles.nav = {
      onEnter: function (it, i) {
        if (i === 0) App.show('live');
        else App.show('media', { kind: i === 1 ? 'movie' : 'series' });
      }
    };
    el.appendChild(tiles);

    var acts = zone('home-actions', 'row', 'home-actions');
    acts.setAttribute('data-up', 'home-tiles');
    acts.setAttribute('data-down', 'home-continue');
    var adefs = [['search', ICON.search], ['playlists', ICON.list], ['settings', ICON.settings], ['reload', ICON.reload]];
    U.each(adefs, function (d) {
      var b = U.el('div', 'abtn f');
      var ic = U.el('span', 'abtn-icon'); ic.innerHTML = d[1];
      b.appendChild(ic); b.appendChild(U.el('span', null, T(d[0])));
      acts.appendChild(b);
    });
    acts.nav = {
      onEnter: function (it, i) {
        if (i === 0) App.show('search');
        else if (i === 1) App.show('playlists');
        else if (i === 2) App.show('settings');
        else App.loadLibrary();
      }
    };
    el.appendChild(acts);

    var zones = [tiles, acts];
    var cont = UserData.continueList().slice(0, 8);
    if (cont.length) {
      el.appendChild(U.el('div', 'row-title', T('continue_watching')));
      var cz = zone('home-continue', 'row', 'home-continue');
      cz.setAttribute('data-up', 'home-actions');
      U.each(cont, function (it) { cz.appendChild(posterCard(it)); });
      cz.nav = {
        onEnter: function (x, i) {
          var it = cont[i];
          App.show('player', { item: it, list: [it], index: 0, kind: it.kind, start: it.pos });
        }
      };
      el.appendChild(cz);
      zones.push(cz);
    }
    el.className = 'screen screen-home' + (cont.length ? ' has-continue' : '');
    el.appendChild(U.el('div', 'home-foot', T('disclaimer')));
    if (keep && this.zones) {
      for (var i = 0; i < zones.length && i < this.zones.length; i++) zones[i]._idx = this.zones[i]._idx;
    }
    var start = keep && this.zones ? zones[Math.min(this.zoneIdx || 0, zones.length - 1)] : tiles;
    this.zones = zones;
    Nav.set(zones, start);
  },
  key: function (c) { this.zoneIdx = Nav.zi; return false; },
  back: function () {
    Modal.confirm(T('exit_q'), function () {
      try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); }
    });
    return true;
  }
};

/* ======================= LIVE TV ======================= */
Screens.live = {
  open: function () {
    var self = this, el = U.clear(this.el);
    this.catIdx = -1; this.items = []; this.previewUrl = null;
    el.appendChild(header(T('live')));
    var body = U.el('div', 'live-body');
    this.catZone = zone('panel cats', 'list', 'live-cats');
    this.chanZone = zone('panel chans', 'list', 'live-chans');
    var right = U.el('div', 'live-right');
    this.preview = U.el('div', 'preview');
    this.previewMsg = U.el('div', 'preview-msg');
    this.preview.appendChild(this.previewMsg);
    this.info = U.el('div', 'panel info');
    right.appendChild(this.preview); right.appendChild(this.info);
    body.appendChild(this.catZone); body.appendChild(this.chanZone); body.appendChild(right);
    el.appendChild(body);
    el.appendChild(hints([['red', T('hint_fav')], ['yellow', T('hint_search')]]));
    this.setPreviewMsg(LANG === 'ar' ? 'اختر قناة واضغط OK للمعاينة' : 'Select a channel and press OK to preview');

    U.loading(true);
    Library.load('live', function (err, sec) {
      U.loading(false);
      if (err) { U.toast(T('load_error')); App.back(); return; }
      self.sec = sec; self.render();
    });
  },

  render: function () {
    var self = this;
    this.cats = [
      { id: '_fav', name: T('favorites'), special: 'fav' },
      { id: '_recent', name: T('recent'), special: 'recent' },
      { id: '_all', name: T('all'), special: 'all', count: Library.allItems('live').length }
    ].concat(this.sec.cats);
    U.each(this.cats, function (c) {
      var row = U.el('div', 'cat f');
      row.appendChild(U.el('span', 'cat-name', c.name));
      if (Library.isAdult(c)) { var l = U.el('span', 'lock'); l.innerHTML = ICON.lock; row.appendChild(l); }
      else if (!c.special || c.count) row.appendChild(U.el('span', 'count', String(c.count || c.items.length)));
      self.catZone.appendChild(row);
    });
    var showDeb = debounce(function (i) { self.showCat(i); }, 220);
    this.catZone.nav = {
      onFocus: function (it, i) { showDeb(i); },
      onEnter: function (it, i) {
        var go = function () { self.showCat(i, true); Nav.enter(1); };
        if (Library.isAdult(self.cats[i])) withPin(go); else go();
      }
    };
    var epgDeb = debounce(function (i) { self.showInfo(self.items[i]); }, 400);
    this.chanZone.nav = {
      onFocus: function (it, i) { epgDeb(i); },
      onEnter: function (it, i) { self.enterChan(i); },
      onNearEnd: function () { if (self.lazy) self.lazy.more(); }
    };
    var start = UserData.favsOf('live').length ? 0 : 2;
    this.catZone._idx = start;
    Nav.set([this.catZone, this.chanZone], this.catZone);
    this.showCat(start);
  },

  catItems: function (c) {
    if (c.special === 'fav') return UserData.favsOf('live');
    if (c.special === 'recent') return UserData.recentLive();
    if (c.special === 'all') return Library.allItems('live');
    return c.items;
  },

  showCat: function (i, force) {
    if (i === this.catIdx && !force) return;
    this.catIdx = i;
    U.each(U.$$('.cat', this.catZone), function (r, k) { r.classList[k === i ? 'add' : 'remove']('sel'); });
    var c = this.cats[i], self = this, z = this.chanZone;
    U.clear(z); z._idx = 0; z.scrollTop = 0; this.lazy = null;
    if (isLocked(c)) { this.items = []; z.appendChild(emptyMsg(T('locked'))); return; }
    this.items = this.catItems(c);
    if (!this.items.length) { z.appendChild(emptyMsg()); return; }
    this.lazy = new U.Lazy(z, this.items, function (ch, n) { return self.chanRow(ch, n); }, 80);
    for (var k = 0; k < this.items.length; k++) if (this.items[k].url === Player.url) { z._idx = k; while (this.lazy.n <= k) this.lazy.more(); break; }
  },

  chanRow: function (ch, n) {
    var r = U.el('div', 'chan f' + (ch.url === Player.url ? ' playing' : ''));
    r.appendChild(U.el('span', 'num', String(ch.num || n + 1)));
    r.appendChild(thumb(ch.logo, 'clogo', ch.name));
    r.appendChild(U.el('span', 'cname', ch.name));
    if (UserData.isFav(ch)) { var s = U.el('span', 'fav'); s.innerHTML = ICON.star; r.appendChild(s); }
    return r;
  },

  markPlaying: function () {
    var self = this;
    U.each(U.$$('.chan', this.chanZone), function (r, i) {
      if (self.items[i] && self.items[i].url === Player.url) r.classList.add('playing'); else r.classList.remove('playing');
    });
  },

  setPreviewMsg: function (t) { this.previewMsg.textContent = t || ''; this.previewMsg.style.display = t ? 'flex' : 'none'; },

  enterChan: function (i) {
    var ch = this.items[i], self = this;
    if (!ch) return;
    if (Player.url === ch.url) {
      App.show('player', { item: ch, list: this.items, index: i, kind: 'live', fromPreview: true });
      return;
    }
    this.setPreviewMsg('');
    this.preview.classList.add('loading');
    Player.play(ch.url, {
      rect: App.rectOf(this.preview),
      onBuffer: function (b) { if (!b) self.preview.classList.remove('loading'); },
      onTime: function () { self.preview.classList.remove('loading'); },
      onError: function () { self.preview.classList.remove('loading'); self.setPreviewMsg(T('play_error')); }
    });
    UserData.addRecentLive(ch);
    this.markPlaying();
    this.showInfo(ch);
    U.toast(T('press_ok_full'));
  },

  showInfo: function (ch) {
    var inf = U.clear(this.info), self = this;
    if (!ch) return;
    var top = U.el('div', 'info-top');
    top.appendChild(thumb(ch.logo, 'clogo big', ch.name));
    top.appendChild(U.el('div', 'info-name', ch.name));
    inf.appendChild(top);
    var epgBox = U.el('div', 'epg', T('loading'));
    inf.appendChild(epgBox);
    Library.epg(ch, function (err, list) {
      if (self.info.firstChild !== top) return;
      U.clear(epgBox);
      var now = Date.now();
      list = (list || []).filter(function (p) { return p.end.getTime() > now; });
      if (!list.length) { epgBox.appendChild(U.el('div', 'muted', T('no_epg'))); return; }
      U.each(list.slice(0, 3), function (p, k) {
        var row = U.el('div', 'epg-row' + (k === 0 ? ' now' : ''));
        row.appendChild(U.el('span', 'epg-tag', k === 0 ? T('now') : U.hhmm(p.start)));
        var tt = U.el('div', 'epg-txt');
        tt.appendChild(U.el('b', null, p.title));
        tt.appendChild(U.el('small', null, U.ltr(U.hhmm(p.start) + ' - ' + U.hhmm(p.end))));
        if (k === 0) {
          var bar = U.el('div', 'pbar'), f = U.el('i');
          f.style.width = Math.max(0, Math.min(100, (now - p.start) / (p.end - p.start) * 100)) + '%';
          bar.appendChild(f); tt.appendChild(bar);
          if (p.desc) tt.appendChild(U.el('p', 'epg-desc', p.desc));
        }
        row.appendChild(tt);
        epgBox.appendChild(row);
      });
    });
  },

  resume: function () {
    if (Player.url) {
      Player.place(App.rectOf(this.preview));
      for (var k = 0; k < this.items.length; k++) {
        if (this.items[k].url === Player.url) {
          while (this.lazy && this.lazy.n <= k) this.lazy.more();
          Nav.select(this.chanZone, k);
          this.showInfo(this.items[k]);
          break;
        }
      }
    }
    this.markPlaying();
  },

  key: function (c) {
    if (c === K.RED && Nav.zone() === this.chanZone) {
      var i = this.chanZone._idx || 0, ch = this.items[i];
      if (!ch) return true;
      var fav = UserData.toggleFav(ch), row = U.$$('.chan', this.chanZone)[i];
      var star = U.$('.fav', row);
      if (fav && !star) { star = U.el('span', 'fav'); star.innerHTML = ICON.star; row.appendChild(star); }
      if (!fav && star) row.removeChild(star);
      if (this.cats[this.catIdx].special === 'fav') { this.showCat(this.catIdx, true); Nav.enter(1) || Nav.enter(0); }
      return true;
    }
    if (c === K.YELLOW) { App.show('search'); return true; }
    if (c === K.CH_UP || c === K.CH_DOWN || c === K.PAGE_UP || c === K.PAGE_DOWN) {
      Nav.move(c === K.CH_UP || c === K.PAGE_UP ? 'up' : 'down'); return true;
    }
    return false;
  },
  back: function () { Player.stop(); return false; }
};

/* ======================= MOVIES / SERIES ======================= */
Screens.media = {
  open: function (p) {
    var self = this, el = U.clear(this.el);
    this.kind = p.kind; this.catIdx = -1; this.items = [];
    el.appendChild(header(T(p.kind === 'movie' ? 'movies' : 'series')));
    var body = U.el('div', 'media-body');
    this.catZone = zone('panel cats', 'list', 'media-cats');
    this.grid = zone('grid', 'grid', 'media-grid');
    body.appendChild(this.catZone); body.appendChild(this.grid);
    el.appendChild(body);
    el.appendChild(hints([['red', T('hint_fav')], ['yellow', T('hint_search')]]));
    U.loading(true);
    Library.load(p.kind, function (err, sec) {
      U.loading(false);
      if (err) { U.toast(T('load_error')); App.back(); return; }
      self.sec = sec; self.render();
    });
  },

  render: function () {
    var self = this, kind = this.kind;
    var cats = [{ id: '_fav', name: T('favorites'), special: 'fav' }];
    if (kind === 'movie') cats.push({ id: '_cont', name: T('continue_watching'), special: 'cont' });
    if (kind === 'movie' && Library.xt) cats.push({ id: '_new', name: T('recently_added'), special: 'new' });
    cats.push({ id: '_all', name: T('all'), special: 'all', count: Library.allItems(kind).length });
    this.cats = cats.concat(this.sec.cats);
    U.each(this.cats, function (c) {
      var row = U.el('div', 'cat f');
      row.appendChild(U.el('span', 'cat-name', c.name));
      if (Library.isAdult(c)) { var l = U.el('span', 'lock'); l.innerHTML = ICON.lock; row.appendChild(l); }
      else if (!c.special || c.count) row.appendChild(U.el('span', 'count', String(c.count || c.items.length)));
      self.catZone.appendChild(row);
    });
    var showDeb = debounce(function (i) { self.showCat(i); }, 250);
    this.catZone.nav = {
      onFocus: function (it, i) { showDeb(i); },
      onEnter: function (it, i) {
        var go = function () { self.showCat(i, true); Nav.enter(1); };
        if (Library.isAdult(self.cats[i])) withPin(go); else go();
      }
    };
    this.grid.nav = {
      onEnter: function (it, i) { openItem(self.items[i]); },
      onNearEnd: function () { if (self.lazy) self.lazy.more(); }
    };
    var start = this.cats.indexOf(this.cats.filter(function (c) { return c.special === 'all'; })[0]);
    if (UserData.favsOf(kind).length) start = 0;
    this.catZone._idx = start;
    Nav.set([this.catZone, this.grid], this.catZone);
    this.showCat(start);
  },

  catItems: function (c) {
    var kind = this.kind;
    if (c.special === 'fav') return UserData.favsOf(kind);
    if (c.special === 'cont') return UserData.continueList();
    if (c.special === 'new') return Library.allItems(kind).slice().sort(function (a, b) { return (b.added || 0) - (a.added || 0); }).slice(0, 120);
    if (c.special === 'all') return Library.allItems(kind);
    return c.items;
  },

  showCat: function (i, force) {
    if (i === this.catIdx && !force) return;
    this.catIdx = i;
    U.each(U.$$('.cat', this.catZone), function (r, k) { r.classList[k === i ? 'add' : 'remove']('sel'); });
    var c = this.cats[i], g = this.grid;
    U.clear(g); g._idx = 0; g.scrollTop = 0; this.lazy = null;
    if (isLocked(c)) { this.items = []; g.appendChild(emptyMsg(T('locked'))); return; }
    this.items = this.catItems(c);
    if (!this.items.length) { g.appendChild(emptyMsg()); return; }
    this.lazy = new U.Lazy(g, this.items, posterCard, 42);
  },

  /* re-render the current category (refreshes favorites / progress) and keep the focus position */
  resume: function () {
    if (!this.cats || this.catIdx < 0) return;
    var idx = this.grid._idx || 0, inGrid = Nav.zone() === this.grid;
    this.showCat(this.catIdx, true);
    if (!this.lazy) { if (inGrid) Nav.enter(0); return; }
    idx = Math.min(idx, this.items.length - 1);
    while (this.lazy.n <= idx) this.lazy.more();
    this.grid._idx = idx;
    if (inGrid) Nav.enter(1);
  },

  key: function (c) {
    if (c === K.RED && Nav.zone() === this.grid) {
      var it = this.items[this.grid._idx || 0];
      if (it) { UserData.toggleFav(it); this.resume(); }
      return true;
    }
    if (c === K.YELLOW) { App.show('search'); return true; }
    return false;
  }
};

/* ======================= MOVIE DETAILS ======================= */
Screens.details = {
  open: function (p) {
    var self = this, it = p.item, el = U.clear(this.el);
    this.item = it;
    this.bg = U.el('div', 'details-bg');
    if (it.logo) this.bg.style.backgroundImage = 'url("' + it.logo + '")';
    el.appendChild(this.bg);
    el.appendChild(U.el('div', 'details-shade'));
    el.appendChild(header(T('movies')));
    var body = U.el('div', 'details-body');
    body.appendChild(thumb(it.logo, 'details-poster', it.name));
    var col = U.el('div', 'details-col');
    col.appendChild(U.el('h1', 'details-title', it.name));
    this.meta = U.el('div', 'details-meta'); col.appendChild(this.meta);
    this.plot = U.el('p', 'details-plot', it.plot || ''); col.appendChild(this.plot);
    this.btns = zone('btns', 'row', 'details-btns');
    col.appendChild(this.btns);
    body.appendChild(col);
    el.appendChild(body);
    this.setMeta(it);
    this.buildBtns();
    Library.movieInfo(it, function (err, info) {
      if (self.item !== it || !info) return;
      if (info.plot) self.plot.textContent = info.plot;
      if (info.backdrop) self.bg.style.backgroundImage = 'url("' + info.backdrop + '")';
      self.setMeta({ year: info.year, rating: info.rating || it.rating, duration: info.duration, genre: info.genre });
    });
  },
  setMeta: function (m) {
    U.clear(this.meta);
    var parts = [];
    if (m.year) parts.push(String(m.year).substr(0, 4));
    if (m.rating && +m.rating > 0) parts.push('★ ' + (+m.rating).toFixed(1));
    if (m.duration) parts.push(m.duration);
    if (m.genre) parts.push(m.genre);
    U.each(parts, function (p) { this.meta.appendChild(U.el('span', 'chip', p)); }.bind(this));
  },
  buildBtns: function () {
    var it = this.item, b = U.clear(this.btns), pos = UserData.getPos(it.url), acts = [];
    function btn(label, icon, fn, primary) {
      var e = U.el('div', 'btn f' + (primary ? ' primary' : ''));
      if (icon) { var i = U.el('span', 'btn-icon'); i.innerHTML = icon; e.appendChild(i); }
      e.appendChild(U.el('span', null, label)); b.appendChild(e); acts.push(fn);
    }
    if (pos) btn(T('resume') + ' ' + U.fmtTime(pos), ICON.play, function () {
      App.show('player', { item: it, list: [it], index: 0, kind: 'movie', start: pos });
    }, true);
    btn(T('play'), ICON.play, function () {
      App.show('player', { item: it, list: [it], index: 0, kind: 'movie', start: 0 });
    }, !pos);
    var self = this;
    btn(UserData.isFav(it) ? T('remove_fav') : T('add_fav'), ICON.star, function () {
      UserData.toggleFav(it); self.buildBtns();
    });
    b.nav = { onEnter: function (e, i) { acts[i](); } };
    Nav.set([b], b);
  },
  resume: function () { this.btns._idx = 0; this.buildBtns(); }
};

/* ======================= SERIES ======================= */
Screens.series = {
  open: function (p) {
    var self = this, s = p.item, el = U.clear(this.el);
    this.s = s; this.season = null;
    var bg = U.el('div', 'details-bg');
    if (s.logo) bg.style.backgroundImage = 'url("' + s.logo + '")';
    el.appendChild(bg);
    el.appendChild(U.el('div', 'details-shade'));
    el.appendChild(header(T('series')));
    var body = U.el('div', 'series-body');
    var left = U.el('div', 'series-left');
    left.appendChild(thumb(s.logo, 'series-poster', s.name));
    left.appendChild(U.el('h1', 'details-title small', s.name));
    this.meta = U.el('div', 'details-meta'); left.appendChild(this.meta);
    this.plot = U.el('p', 'details-plot', s.plot || ''); left.appendChild(this.plot);
    var right = U.el('div', 'series-right');
    this.seasonZone = zone('seasons', 'row', 'ser-seasons');
    this.seasonZone.setAttribute('data-down', 'ser-eps');
    this.epZone = zone('panel eps', 'list', 'ser-eps');
    this.epZone.setAttribute('data-up', 'ser-seasons');
    this.epZone.setAttribute('data-left', 'none'); this.epZone.setAttribute('data-right', 'none');
    right.appendChild(this.seasonZone); right.appendChild(this.epZone);
    body.appendChild(left); body.appendChild(right);
    el.appendChild(body);
    el.appendChild(hints([['red', T('hint_fav')]]));
    U.loading(true);
    Library.seriesInfo(s, function (err, data) {
      U.loading(false);
      if (self.s !== s) return;
      if (err) { U.toast(T('load_error')); App.back(); return; }
      self.data = data;
      var inf = data.info || {}, parts = [];
      if (inf.year) parts.push(String(inf.year).substr(0, 4));
      if (inf.rating && +inf.rating > 0) parts.push('★ ' + (+inf.rating).toFixed(1));
      if (inf.genre) parts.push(inf.genre);
      U.each(parts, function (x) { self.meta.appendChild(U.el('span', 'chip', x)); });
      if (inf.plot) self.plot.textContent = inf.plot;
      self.render();
    });
  },
  render: function () {
    var self = this, keys = Object.keys(this.data.seasons).sort(function (a, b) { return a - b; });
    this.keys = keys;
    U.clear(this.seasonZone);
    U.each(keys, function (k) { self.seasonZone.appendChild(U.el('div', 'stab f', T('season') + ' ' + k)); });
    this.seasonZone.nav = {
      onFocus: function (e, i) { self.showSeason(i); },
      onEnter: function (e, i) { self.showSeason(i); Nav.enter(1); }
    };
    this.epZone.nav = {
      onEnter: function (e, i) {
        var list = self.eps, ep = list[i];
        App.show('player', { item: ep, list: list, index: i, kind: 'episode', start: UserData.getPos(ep.url) });
      }
    };
    if (!keys.length) { this.epZone.appendChild(emptyMsg()); return; }
    Nav.set([this.seasonZone, this.epZone], this.seasonZone);
    this.showSeason(0);
  },
  showSeason: function (i) {
    if (this.season === i) return;
    this.season = i;
    U.each(U.$$('.stab', this.seasonZone), function (t, k) { t.classList[k === i ? 'add' : 'remove']('sel'); });
    var s = this.s, eps = (this.data.seasons[this.keys[i]] || []).slice().sort(function (a, b) { return a.num - b.num; });
    U.each(eps, function (e) { e.seriesName = s.name; });
    this.eps = eps;
    var z = U.clear(this.epZone); z._idx = 0; z.scrollTop = 0;
    this.renderEps();
  },
  renderEps: function () {
    var z = U.clear(this.epZone), prog = UserData.progress();
    U.each(this.eps, function (e) {
      var r = U.el('div', 'ep f');
      r.appendChild(thumb(e.logo, 'ep-thumb', e.name));
      var t = U.el('div', 'ep-txt');
      t.appendChild(U.el('b', null, T('episode') + ' ' + e.num));
      t.appendChild(U.el('span', null, e.name));
      var p = prog[e.url];
      if (p && p.dur) {
        var bar = U.el('div', 'pbar'), f = U.el('i');
        f.style.width = Math.min(100, p.pos / p.dur * 100) + '%'; bar.appendChild(f); t.appendChild(bar);
      }
      r.appendChild(t);
      z.appendChild(r);
    });
  },
  resume: function () {
    var i = this.epZone._idx || 0;
    this.renderEps();
    if (Nav.zone() === this.epZone) Nav.focus(this.epZone, Math.min(i, this.eps.length - 1), true);
  },
  key: function (c) {
    if (c === K.RED) { UserData.toggleFav(this.s); return true; }
    return false;
  }
};

/* ======================= PLAYER (full screen) ======================= */
Screens.player = {
  open: function (p) {
    var el = U.clear(this.el);
    this.p = p; this.osdTimer = null; this.lastSave = 0;
    this.sub = U.el('div', 'subs'); el.appendChild(this.sub);
    this.spinner = U.el('div', 'pl-spinner'); this.spinner.appendChild(U.el('div', 'spinner')); el.appendChild(this.spinner);
    this.err = U.el('div', 'pl-error'); el.appendChild(this.err);
    this.osd = U.el('div', 'osd'); el.appendChild(this.osd);
    Nav.set([]);
    this.start(p.index, !!p.fromPreview);
  },

  item: function () { return this.p.list[this.p.index]; },

  start: function (index, keep) {
    var self = this, p = this.p;
    p.index = index;
    var it = this.item();
    this.err.style.display = 'none'; this.sub.textContent = '';
    var cbs = {
      onBuffer: function (b) { self.spinner.style.display = b ? 'flex' : 'none'; },
      onTime: function (cur, dur) {
        self.spinner.style.display = 'none';
        self.updateProgress(cur, dur);
        if (p.kind !== 'live' && Date.now() - self.lastSave > 10000) { self.lastSave = Date.now(); UserData.setPos(it, cur, dur); }
      },
      onEnd: function () { self.ended(); },
      onError: function () { self.spinner.style.display = 'none'; self.err.textContent = T('play_error'); self.err.style.display = 'flex'; },
      onSub: function (t) { self.sub.textContent = t || ''; }
    };
    if (keep && Player.url === it.url) { Player.cb = cbs; Player.full(); }
    else {
      this.spinner.style.display = 'flex';
      cbs.start = p.start || 0;
      p.start = 0;
      Player.play(it.url, cbs);
    }
    if (p.kind === 'live') UserData.addRecentLive(it);
    this.buildOsd();
    this.showOsd();
  },

  buildOsd: function () {
    var it = this.item(), p = this.p, o = U.clear(this.osd), self = this;
    var top = U.el('div', 'osd-top');
    var logo = U.el('img', 'osd-logo'); logo.src = 'img/logo.png'; top.appendChild(logo);
    var title = U.el('div', 'osd-title');
    if (p.kind === 'live') title.appendChild(U.el('span', 'osd-num', String(it.num || p.index + 1)));
    title.appendChild(U.el('span', null, it.seriesName ? it.seriesName + ' · ' + T('season') + ' ' + it.season + ' · ' + T('episode') + ' ' + it.num : it.name));
    top.appendChild(title);
    top.appendChild(U.el('div', 'clock'));
    o.appendChild(top);

    var bottom = U.el('div', 'osd-bottom');
    if (p.kind === 'live') {
      this.epgEl = U.el('div', 'osd-epg', '');
      bottom.appendChild(this.epgEl);
      Library.epg(it, function (err, list) {
        if (self.item() !== it) return;
        var now = Date.now();
        list = (list || []).filter(function (x) { return x.end.getTime() > now; });
        U.clear(self.epgEl);
        if (!list.length) { self.epgEl.appendChild(U.el('span', 'muted', T('no_epg'))); return; }
        var a = list[0];
        var l1 = U.el('div', 'osd-epg-now');
        l1.appendChild(U.el('b', 'epg-tag', T('now')));
        l1.appendChild(U.el('span', null, a.title + '  ' + U.ltr('(' + U.hhmm(a.start) + ' - ' + U.hhmm(a.end) + ')')));
        self.epgEl.appendChild(l1);
        var bar = U.el('div', 'pbar'), f = U.el('i');
        f.style.width = Math.max(0, Math.min(100, (now - a.start) / (a.end - a.start) * 100)) + '%';
        bar.appendChild(f); self.epgEl.appendChild(bar);
        if (list[1]) {
          var l2 = U.el('div', 'osd-epg-next');
          l2.appendChild(U.el('b', 'epg-tag dim', T('next')));
          l2.appendChild(U.el('span', null, list[1].title + '  (' + U.hhmm(list[1].start) + ')'));
          self.epgEl.appendChild(l2);
        }
      });
      bottom.appendChild(hints([['up', U.ltr('CH +/-')], ['green', T('hint_audio')], ['blue', T('hint_aspect')], ['red', T('hint_fav')]]));
    } else {
      var row = U.el('div', 'osd-prog');
      this.stateIcon = U.el('span', 'osd-state'); this.stateIcon.innerHTML = ICON.pause;
      this.curEl = U.el('span', 'osd-time', '0:00');
      var bar = U.el('div', 'pbar big'); this.fill = U.el('i'); bar.appendChild(this.fill);
      this.durEl = U.el('span', 'osd-time', '0:00');
      row.appendChild(this.stateIcon); row.appendChild(this.curEl); row.appendChild(bar); row.appendChild(this.durEl);
      bottom.appendChild(row);
      bottom.appendChild(hints([['lr', U.ltr('-10s / +10s')], ['green', T('hint_audio')], ['yellow', T('hint_subs')], ['blue', T('hint_aspect')]]));
    }
    o.appendChild(bottom);
    updateClocks();
  },

  updateProgress: function (cur, dur) {
    if (!this.fill) return;
    this.curEl.textContent = U.fmtTime(cur);
    this.durEl.textContent = U.fmtTime(dur);
    this.fill.style.width = dur ? Math.min(100, cur / dur * 100) + '%' : '0';
  },

  showOsd: function (stay) {
    var self = this;
    this.osd.classList.add('show');
    clearTimeout(this.osdTimer);
    if (!stay) this.osdTimer = setTimeout(function () { if (Player.playing) self.osd.classList.remove('show'); }, 5000);
  },
  toggleOsd: function () {
    if (this.osd.classList.contains('show')) this.osd.classList.remove('show'); else this.showOsd();
  },

  zap: function (d) {
    var n = this.p.list.length;
    if (n < 2) return;
    this.start((this.p.index + d + n) % n, false);
  },

  ended: function () {
    var p = this.p, it = this.item();
    if (p.kind !== 'live') UserData.setPos(it, 0, 0);
    if (p.kind === 'episode' && p.index + 1 < p.list.length && U.store.get('autoNext', true)) {
      U.toast(T('next_episode'));
      this.start(p.index + 1, false);
      return;
    }
    App.back();
  },

  saveNow: function () {
    if (this.p.kind === 'live') return;
    var d = Player.duration();
    if (d) UserData.setPos(this.item(), Player.time(), d);
  },

  key: function (c) {
    var p = this.p, live = p.kind === 'live';
    if (K.isBack(c) || c === K.STOP) { App.back(); return true; }
    switch (c) {
      case K.ENTER:
        if (live) this.toggleOsd();
        else { var pl = Player.toggle(); this.stateIcon.innerHTML = pl ? ICON.pause : ICON.play; this.showOsd(!pl); }
        return true;
      case K.PLAYPAUSE: case K.PLAY: case K.PAUSE:
        if (!live) { var pl2 = Player.toggle(); this.stateIcon.innerHTML = pl2 ? ICON.pause : ICON.play; this.showOsd(!pl2); }
        return true;
      case K.INFO: this.toggleOsd(); return true;
      case K.UP: case K.CH_UP: case K.PAGE_UP:
        if (live) this.zap(-1); else this.showOsd(); return true;
      case K.DOWN: case K.CH_DOWN: case K.PAGE_DOWN:
        if (live) this.zap(1); else this.showOsd(); return true;
      case K.LEFT: case K.RIGHT: case K.RW: case K.FF:
        if (!live) {
          var rtl = document.documentElement.getAttribute('dir') === 'rtl';
          var step = (c === K.RW || c === K.FF) ? 60 : 10;
          var fwd = c === K.FF || (c === K.RIGHT && !rtl) || (c === K.LEFT && rtl);
          Player.seek(fwd ? step : -step); this.showOsd();
        } else this.showOsd();
        return true;
      case K.GREEN: { var a = Player.cycleAudio(); U.toast(T('audio_track') + ': ' + (a || '-')); return true; }
      case K.YELLOW: { var s = Player.cycleSubs(); U.toast(T('subtitle') + ': ' + (s || '-')); return true; }
      case K.BLUE: U.toast(T('aspect') + ': ' + Player.cycleAspect()); return true;
      case K.RED: if (p.kind !== 'episode') UserData.toggleFav(this.item()); return true;
    }
    return true;
  },

  back: function () {
    clearTimeout(this.osdTimer);
    this.saveNow();
    var live = this.p.kind === 'live', prev = App.stack[App.stack.length - 2];
    if (!(live && prev && prev.s === Screens.live)) Player.stop();
    return false;
  }
};

/* ======================= SEARCH ======================= */
Screens.search = {
  open: function () {
    var self = this, el = U.clear(this.el);
    el.appendChild(header(T('search')));
    var bar = zone('search-bar', 'row', 'search-bar');
    bar.setAttribute('data-down', 'search-grid');
    this.input = U.el('input', 'search-input f');
    this.input.type = 'text';
    this.input.setAttribute('placeholder', T('search_ph'));
    bar.appendChild(this.input);
    el.appendChild(bar);
    this.count = U.el('div', 'row-title', '');
    el.appendChild(this.count);
    this.grid = zone('grid search-grid', 'grid', 'search-grid');
    this.grid.setAttribute('data-up', 'search-bar');
    el.appendChild(this.grid);
    this.grid.nav = {
      onEnter: function (it, i) { openItem(self.results[i]); },
      onNearEnd: function () { if (self.lazy) self.lazy.more(); }
    };
    this.results = [];
    var run = debounce(function () { self.run(); }, 450);
    this.input.addEventListener('input', run);
    Nav.set([bar, this.grid], bar);
    // make sure every section is loaded so search covers all content
    var kinds = ['live', 'movie', 'series'], k = 0;
    U.loading(true);
    (function next() {
      if (k >= kinds.length) { U.loading(false); return; }
      Library.load(kinds[k++], function () { next(); });
    })();
  },
  run: function () {
    var q = U.norm(this.input.value.trim()), out = [];
    var g = U.clear(this.grid); g._idx = 0; g.scrollTop = 0;
    if (q.length < 2) { this.results = []; this.count.textContent = ''; return; }
    U.each(['live', 'movie', 'series'], function (kind) {
      var s = Library.sections[kind];
      if (!s) return;
      for (var i = 0; i < s.cats.length; i++) {
        if (isLocked(s.cats[i])) continue;
        var items = s.cats[i].items;
        for (var j = 0; j < items.length && out.length < 300; j++) if (U.norm(items[j].name).indexOf(q) >= 0) out.push(items[j]);
      }
    });
    this.results = out;
    this.count.textContent = T('results') + ': ' + out.length;
    if (!out.length) { g.appendChild(emptyMsg()); return; }
    this.lazy = new U.Lazy(g, out, function (it) {
      var c = posterCard(it);
      c.appendChild(U.el('span', 'kind kind-' + it.kind, T(it.kind === 'live' ? 'live' : it.kind === 'movie' ? 'movies' : 'series')));
      if (it.kind === 'live') c.className += ' is-live';
      return c;
    }, 42);
  },
  resume: function () { }
};

/* ======================= PLAYLISTS ======================= */
Screens.playlists = {
  open: function () { this.build(); },
  resume: function () { this.build(); },
  build: function () {
    var self = this, el = U.clear(this.el), list = Playlists.all(), act = Playlists.active();
    el.appendChild(header(T('playlists')));
    var z = zone('pl-list', 'list', 'pl-list');
    var add = U.el('div', 'plrow add f');
    add.appendChild(U.el('span', 'plus', '+'));
    add.appendChild(U.el('b', null, T('add_playlist')));
    z.appendChild(add);
    U.each(list, function (p) {
      var r = U.el('div', 'plrow f');
      var t = U.el('div', 'pl-txt');
      t.appendChild(U.el('b', null, p.name || '-'));
      t.appendChild(U.el('small', null, (p.type === 'xtream' ? 'Xtream · ' + p.server : 'M3U · ' + p.url)));
      r.appendChild(U.el('span', 'pl-type', p.type === 'xtream' ? 'XC' : 'M3U'));
      r.appendChild(t);
      if (act && act.id === p.id) r.appendChild(U.el('span', 'pl-active', T('active')));
      z.appendChild(r);
    });
    this.list = list;
    z.nav = {
      onEnter: function (e, i) {
        if (i === 0) return App.show('plform', {});
        Playlists.setActive(list[i - 1].id);
        App.loadLibrary();
      }
    };
    this.zone = z;
    el.appendChild(z);
    el.appendChild(hints([['red', T('hint_delete')], ['green', T('hint_edit')]]));
    Nav.set([z], z);
  },
  key: function (c) {
    var i = (this.zone._idx || 0) - 1, p = this.list[i], self = this;
    if (!p) return false;
    if (c === K.RED) {
      Modal.confirm(T('delete') + ' "' + p.name + '"?', function () {
        Playlists.remove(p.id); U.toast(T('pl_deleted'));
        self.zone._idx = 0; self.build();
      });
      return true;
    }
    if (c === K.GREEN) { App.show('plform', { pl: p }); return true; }
    return false;
  }
};

Screens.plform = {
  open: function (p) {
    var self = this, el = U.clear(this.el), pl = p.pl || { type: 'm3u', name: '', url: '', server: '', user: '', pass: '' };
    this.pl = JSON.parse(JSON.stringify(pl));
    this.first = !!p.first;
    el.appendChild(header(T(p.pl ? 'edit_playlist' : 'add_playlist')));
    var wrap = U.el('div', 'form-wrap');
    if (p.first) {
      var w = U.el('div', 'welcome');
      var logo = U.el('img', 'welcome-logo'); logo.src = 'img/logo.png'; w.appendChild(logo);
      w.appendChild(U.el('h2', null, T('no_playlist_title')));
      w.appendChild(U.el('p', null, T('no_playlist_text')));
      w.appendChild(U.el('p', 'muted small', T('disclaimer')));
      wrap.appendChild(w);
    }
    this.form = zone('form', 'list', 'pl-form');
    wrap.appendChild(this.form);
    el.appendChild(wrap);
    this.render();
  },
  field: function (label, key, type) {
    var row = U.el('label', 'field');
    row.appendChild(U.el('span', 'field-label', label));
    var inp = U.el('input', 'f');
    inp.type = type || 'text';
    inp.value = this.pl[key] || '';
    inp.setAttribute('dir', 'ltr');
    var self = this;
    inp.addEventListener('input', function () { self.pl[key] = inp.value; });
    if (key === 'name') inp.setAttribute('dir', 'auto');
    row.appendChild(inp);
    return row;
  },
  render: function () {
    var self = this, f = U.clear(this.form), pl = this.pl, actions = [];
    f.appendChild(this.field(T('pl_name'), 'name')); actions.push(null);
    var tg = U.el('div', 'toggle f');
    tg.appendChild(U.el('span', 'field-label', T('pl_type')));
    var opts = U.el('div', 'toggle-opts');
    opts.appendChild(U.el('span', pl.type === 'm3u' ? 'on' : '', 'M3U URL'));
    opts.appendChild(U.el('span', pl.type === 'xtream' ? 'on' : '', 'Xtream Codes'));
    tg.appendChild(opts);
    f.appendChild(tg);
    actions.push(function () { pl.type = pl.type === 'm3u' ? 'xtream' : 'm3u'; self.render(); Nav.focus(f, 1, true); });
    if (pl.type === 'm3u') { f.appendChild(this.field(T('pl_url'), 'url', 'url')); actions.push(null); }
    else {
      f.appendChild(this.field(T('pl_server'), 'server', 'url')); actions.push(null);
      f.appendChild(this.field(T('pl_user'), 'user')); actions.push(null);
      f.appendChild(this.field(T('pl_pass'), 'pass', 'password')); actions.push(null);
    }
    var btns = U.el('div', 'form-btns');
    var save = U.el('div', 'btn primary f', T('save')), cancel = U.el('div', 'btn f', T('cancel'));
    btns.appendChild(save); btns.appendChild(cancel);
    f.appendChild(btns);
    actions.push(function () { self.save(); });
    actions.push(function () { if (self.first) U.toast(T('fill_fields')); else App.back(); });
    f.nav = { onEnter: function (e, i) { if (actions[i]) actions[i](); } };
    Nav.set([f], f);
  },
  save: function () {
    var pl = this.pl;
    if (pl.type === 'm3u') {
      var xt = Playlists.detectXtream(pl.url);
      if (xt) { pl.type = 'xtream'; pl.server = xt.server; pl.user = xt.user; pl.pass = xt.pass; U.toast(T('pl_detected_xtream')); }
    }
    if ((pl.type === 'm3u' && !pl.url.trim()) || (pl.type === 'xtream' && (!pl.server.trim() || !pl.user.trim() || !pl.pass.trim()))) {
      U.toast(T('fill_fields')); return;
    }
    if (!pl.name.trim()) pl.name = pl.type === 'xtream' ? pl.user : 'Playlist';
    pl = Playlists.upsert(pl);
    Playlists.setActive(pl.id);
    U.toast(T('pl_saved'));
    App.loadLibrary();
  },
  back: function () { if (this.first) { Screens.home.back(); return true; } return false; }
};

/* ======================= SETTINGS ======================= */
Screens.settings = {
  open: function () { this.build(); },
  resume: function () { this.build(); },
  build: function () {
    var self = this, el = U.clear(this.el);
    el.appendChild(header(T('settings')));
    var body = U.el('div', 'settings-body');
    var z = zone('panel set-list', 'list', 'set-list');
    var rows = [
      [T('language'), T('lang_name'), function () { LANG = LANG === 'ar' ? 'en' : 'ar'; U.store.set('lang', LANG); applyLang(); App.reset('home'); App.show('settings'); }],
      [T('live_format'), U.store.get('liveFormat', 'ts') === 'ts' ? 'MPEG-TS' : 'HLS (m3u8)', function () {
        U.store.set('liveFormat', U.store.get('liveFormat', 'ts') === 'ts' ? 'm3u8' : 'ts');
        if (Library.xt) delete Library.sections.live;
        self.build();
      }],
      [T('parental'), U.store.get('parental', true) ? T('parental_on') : T('parental_off'), function () {
        withPin(function () { U.store.set('parental', !U.store.get('parental', true)); App.unlocked = false; self.build(); });
      }],
      [T('change_pin'), '••••', function () {
        withPin(function () {
          PinPad.open(T('new_pin'), function (pin) { U.store.set('pin', pin); PinPad.close(); U.toast(T('pin_changed')); });
        });
      }],
      [T('autoplay_next'), U.store.get('autoNext', true) ? T('on') : T('off'), function () { U.store.set('autoNext', !U.store.get('autoNext', true)); self.build(); }],
      [T('playlists'), '', function () { App.show('playlists'); }],
      [T('clear_history'), '', function () { UserData.clearHistory(); U.toast(T('cleared')); }]
    ];
    U.each(rows, function (r) {
      var row = U.el('div', 'setrow f');
      row.appendChild(U.el('span', null, r[0]));
      if (r[1]) row.appendChild(U.el('b', null, r[1]));
      z.appendChild(row);
    });
    z.nav = { onEnter: function (e, i) { rows[i][2](); } };
    body.appendChild(z);
    var about = U.el('div', 'panel about');
    var logo = U.el('img', 'about-logo'); logo.src = 'img/logo.png'; about.appendChild(logo);
    about.appendChild(U.el('div', 'about-ver', T('version') + ' ' + App.version));
    about.appendChild(U.el('p', null, T('disclaimer')));
    about.appendChild(U.el('p', 'muted', 'M3U · M3U8 · Xtream Codes · HLS · MPEG-TS · MP4 · MKV'));
    body.appendChild(about);
    el.appendChild(body);
    var idx = this.zone ? this.zone._idx : 0;
    this.zone = z; z._idx = idx || 0;
    Nav.set([z], z);
  }
};

/* ======================= MODAL + PIN PAD ======================= */
var Modal = {
  open: false, saved: null, keyFn: null,
  show: function (content, zones, start, keyFn) {
    var m = U.clear(U.$('#modal'));
    var box = U.el('div', 'modal-box');
    box.appendChild(content);
    m.appendChild(box);
    m.style.display = 'flex';
    if (!this.open) this.saved = Nav.save();
    this.open = true; this.keyFn = keyFn;
    Nav.set(zones, start);
  },
  close: function () {
    if (!this.open) return;
    U.$('#modal').style.display = 'none';
    this.open = false;
    Nav.restore(this.saved);
  },
  key: function (c) {
    if (this.keyFn && this.keyFn(c)) return;
    if (K.isBack(c)) { this.close(); return; }
    Nav.handle(c);
  },
  confirm: function (text, yes) {
    var c = U.el('div', 'confirm');
    c.appendChild(U.el('h3', null, text));
    var z = zone('modal-btns', 'row');
    z.appendChild(U.el('div', 'btn primary f', T('yes')));
    z.appendChild(U.el('div', 'btn f', T('no')));
    z.nav = { onEnter: function (e, i) { Modal.close(); if (i === 0) yes(); } };
    c.appendChild(z);
    this.show(c, [z], z);
    Nav.focus(z, 1, true);
  }
};

var PinPad = {
  open: function (title, cb) {
    var self = this;
    this.cb = cb; this.val = '';
    var c = U.el('div', 'pinpad');
    c.appendChild(U.el('h3', null, title));
    this.dots = U.el('div', 'pin-dots');
    for (var i = 0; i < 4; i++) this.dots.appendChild(U.el('i'));
    c.appendChild(this.dots);
    var z = zone('pin-keys', 'grid');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
    U.each(keys, function (k) { z.appendChild(U.el('div', 'pkey f', k)); });
    z.nav = {
      onEnter: function (e, i) {
        var k = keys[i];
        if (k === '⌫') self.val = self.val.slice(0, -1);
        else if (k === '✓') { if (self.val.length === 4) self.cb(self.val); return; }
        else self.add(k);
        self.paint();
      }
    };
    c.appendChild(z);
    Modal.show(c, [z], z, function (code) {
      if (code >= 48 && code <= 57) { self.add(String(code - 48)); self.paint(); return true; }
      return false;
    });
    this.paint();
  },
  add: function (d) {
    if (this.val.length < 4) this.val += d;
    this.paint();
    if (this.val.length === 4) { var self = this; setTimeout(function () { if (self.val.length === 4) self.cb(self.val); }, 150); }
  },
  paint: function () {
    var n = this.val.length;
    U.each(U.$$('i', this.dots), function (d, i) { d.className = i < n ? 'on' : ''; });
  },
  reset: function () { this.val = ''; this.paint(); },
  close: function () { Modal.close(); }
};
