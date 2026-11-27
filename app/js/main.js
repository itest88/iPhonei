/* iPTVKSA - app bootstrap, screen stack and key routing */
var App = {
  version: '1.0.0',
  stack: [], scale: 1, unlocked: false,

  top: function () { return this.stack[this.stack.length - 1]; },

  show: function (name, params) {
    var s = Screens[name], top = this.top();
    if (top) { top.nav = Nav.save(); top.s.el.style.display = 'none'; }
    if (!s.el) { s.el = U.el('section', 'screen screen-' + name); U.$('#screens').appendChild(s.el); }
    s.el.style.display = 'block';
    this.stack.push({ s: s, name: name });
    s.open(params || {});
  },

  back: function () {
    var top = this.top();
    if (!top) return;
    if (top.s.back && top.s.back()) return;
    if (this.stack.length <= 1) return;
    this.stack.pop();
    top.s.el.style.display = 'none';
    var prev = this.top();
    prev.s.el.style.display = 'block';
    if (prev.nav) Nav.restore(prev.nav);
    if (prev.s.resume) prev.s.resume();
  },

  reset: function (name, params) {
    U.each(this.stack, function (e) { e.s.el.style.display = 'none'; });
    this.stack = [];
    this.show(name, params);
  },

  /* (Re)load the active playlist, then go to the home screen. */
  loadLibrary: function () {
    var pl = Playlists.active();
    Player.stop();
    if (!pl) { this.reset('plform', { first: true }); return; }
    Library.reset(pl);
    U.loading(true, T('loading') + '  ' + (pl.name || ''));
    Library.init(function (err) {
      U.loading(false);
      if (err) {
        App.reset('home');
        var c = U.el('div', 'confirm');
        c.appendChild(U.el('h3', null, T(err.auth ? 'auth_error' : 'load_error')));
        var z = U.el('div', 'zone modal-btns'); z.setAttribute('data-type', 'row');
        z.appendChild(U.el('div', 'btn primary f', T('reload')));
        z.appendChild(U.el('div', 'btn f', T('playlists')));
        z.nav = { onEnter: function (e, i) { Modal.close(); if (i === 0) App.loadLibrary(); else App.show('playlists'); } };
        c.appendChild(z);
        Modal.show(c, [z], z);
        return;
      }
      App.reset('home');
    });
  },

  rectOf: function (el) {
    var r = el.getBoundingClientRect(), s = this.scale;
    return { x: Math.round(r.left / s), y: Math.round(r.top / s), w: Math.round(r.width / s), h: Math.round(r.height / s) };
  },

  fit: function () {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1;
    this.scale = s;
    var a = U.$('#app');
    a.style.transform = 'scale(' + s + ')';
  }
};

/* Keyboard fallbacks so the app can be tested on a computer */
var DEV_KEYS = { 82: K.RED, 71: K.GREEN, 89: K.YELLOW, 66: K.BLUE, 73: K.INFO, 32: K.PLAYPAUSE };

document.addEventListener('keydown', function (e) {
  var c = e.keyCode, ae = document.activeElement;
  if (ae && ae.tagName === 'INPUT') {
    if (c === K.DONE || c === K.CANCEL || c === K.ENTER || c === K.UP || c === K.DOWN || c === K.ESC || c === K.BACK) {
      e.preventDefault();
      ae.blur();
      if (c === K.UP || c === K.DOWN) Nav.handle(c);
      else if (c === K.ENTER || c === K.DONE) Nav.move('down');
    }
    return;
  }
  if (DEV_KEYS[c] && !e.ctrlKey && !e.metaKey) c = DEV_KEYS[c];
  e.preventDefault();
  if (Modal.open) { Modal.key(c); return; }
  var top = App.top();
  if (top && top.s.key && top.s.key(c)) return;
  if (K.isBack(c)) { App.back(); return; }
  Nav.handle(c);
});

window.addEventListener('resize', function () { App.fit(); });

window.onload = function () {
  applyLang();
  K.register();
  App.fit();
  Player.initVisibility();
  App.loadLibrary();
};
