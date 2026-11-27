/*
 * iPTVKSA - remote-control focus navigation.
 * A screen declares "zones" (elements with data-type="list|row|grid"). Focusable children have class "f".
 * Arrows move inside a zone; at its edge they jump to the neighbour zone named in data-up/down/left/right
 * (zone element ids), or by default to the previous/next zone in the order given.
 * Zone callbacks live on zone.nav = { onFocus(item, i), onEnter(item, i), onNearEnd() }.
 */
var Nav = {
  zones: [], zi: 0, cur: null,

  set: function (zones, startZone) {
    this.zones = zones;
    this.zi = Math.max(0, startZone ? zones.indexOf(startZone) : 0);
    this.enter(this.zi, true);
  },
  save: function () { return { zones: this.zones, zi: this.zi }; },
  restore: function (s) { this.zones = s.zones; this.zi = s.zi; this.enter(s.zi, true); },

  items: function (z) { return z ? U.$$('.f', z) : []; },
  zone: function () { return this.zones[this.zi]; },

  enter: function (zi, silent) {
    var z = this.zones[zi];
    if (!z) return false;
    var items = this.items(z);
    if (!items.length) return false;
    this.zi = zi;
    var i = Math.min(z._idx || 0, items.length - 1);
    this.focus(z, i, silent);
    return true;
  },

  focus: function (z, i, silent) {
    var items = this.items(z), it = items[i];
    if (!it) return;
    if (this.cur && this.cur !== it) this.cur.classList.remove('focused');
    it.classList.add('focused');
    this.cur = it;
    z._idx = i;
    this.zi = this.zones.indexOf(z);
    this.reveal(it, z);
    if (z.nav && z.nav.onFocus && !silent) z.nav.onFocus(it, i);
    if (z.nav && z.nav.onNearEnd && i >= items.length - 8) z.nav.onNearEnd();
  },

  /* Select an item programmatically without firing callbacks. */
  select: function (z, i) {
    z._idx = i;
    if (this.zone() === z) this.focus(z, i, true);
  },

  reveal: function (it, z) {
    var c = z.getAttribute('data-scroll') ? document.getElementById(z.getAttribute('data-scroll')) : z;
    if (c.scrollHeight <= c.clientHeight) return;
    var top = it.offsetTop, bottom = top + it.offsetHeight, pad = 24;
    if (top - pad < c.scrollTop) c.scrollTop = Math.max(0, top - pad);
    else if (bottom + pad > c.scrollTop + c.clientHeight) c.scrollTop = bottom + pad - c.clientHeight;
  },

  cols: function (items) {
    if (!items.length) return 1;
    var t = items[0].offsetTop, n = 0;
    for (var i = 0; i < items.length && items[i].offsetTop === t; i++) n++;
    return n || 1;
  },

  move: function (dir) {
    var z = this.zone();
    if (!z) return;
    var items = this.items(z), n = items.length, i = z._idx || 0, ni = -1;
    var type = z.getAttribute('data-type') || 'list';
    if (type === 'list') {
      if (dir === 'up') ni = i - 1; else if (dir === 'down') ni = i + 1;
    } else if (type === 'row') {
      if (dir === 'left') ni = i - 1; else if (dir === 'right') ni = i + 1;
    } else {
      var c = this.cols(items);
      if (dir === 'left' && i % c > 0) ni = i - 1;
      else if (dir === 'right' && i % c < c - 1 && i + 1 < n) ni = i + 1;
      else if (dir === 'up' && i - c >= 0) ni = i - c;
      else if (dir === 'down') {
        if (i + c < n) ni = i + c;
        else if (Math.floor(i / c) < Math.floor((n - 1) / c)) ni = n - 1;
      }
    }
    if (ni >= 0 && ni < n) { this.focus(z, ni); return; }

    var target = z.getAttribute('data-' + dir), tz = -1;
    if (target) {
      if (target === 'none') return;
      for (var k = 0; k < this.zones.length; k++) if (this.zones[k].id === target) tz = k;
    } else {
      var prev = (type === 'list' || type === 'grid') ? 'left' : 'up';
      var next = (type === 'list') ? 'right' : 'down';
      if (type === 'grid' && dir === 'right') return;
      if (dir === prev) tz = this.zi - 1;
      else if (dir === next) tz = this.zi + 1;
    }
    if (tz >= 0 && tz < this.zones.length) this.enter(tz);
  },

  ok: function () {
    var z = this.zone();
    if (!z || !this.cur) return;
    if (this.cur.tagName === 'INPUT') { this.cur.focus(); return; }
    if (z.nav && z.nav.onEnter) z.nav.onEnter(this.cur, z._idx || 0);
  },

  handle: function (code) {
    var z = this.zone(), rtl = z ? window.getComputedStyle(z).direction === 'rtl' : false;
    switch (code) {
      case K.UP: this.move('up'); return true;
      case K.DOWN: this.move('down'); return true;
      case K.LEFT: this.move(rtl ? 'right' : 'left'); return true;
      case K.RIGHT: this.move(rtl ? 'left' : 'right'); return true;
      case K.ENTER: this.ok(); return true;
    }
    return false;
  }
};
