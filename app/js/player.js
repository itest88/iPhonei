/*
 * iPTVKSA - video engine.
 * On Samsung TVs uses the native AVPlay API (HLS, MPEG-TS, MP4, MKV...). In a desktop browser falls back
 * to <video> so the UI can be tested.
 * Rect coordinates are in the 1920x1080 design space (AVPlay also uses 1920x1080).
 */
var Player = {
  av: (typeof webapis !== 'undefined' && webapis.avplay) ? webapis.avplay : null,
  url: null, playing: false, rect: null, cb: {}, aspectIdx: 0,
  aspects: ['PLAYER_DISPLAY_MODE_LETTER_BOX', 'PLAYER_DISPLAY_MODE_FULL_SCREEN', 'PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO'],

  surface: function () { return this.av ? U.$('#av-player') : U.$('#html-player'); },

  place: function (r) {
    this.rect = r;
    var s = this.surface();
    s.style.left = r.x + 'px'; s.style.top = r.y + 'px';
    s.style.width = r.w + 'px'; s.style.height = r.h + 'px';
    s.style.display = 'block';
    if (this.av) { try { this.av.setDisplayRect(r.x, r.y, r.w, r.h); } catch (e) { } }
  },
  full: function () { this.place({ x: 0, y: 0, w: 1920, h: 1080 }); },

  /* opts: { rect, start (sec), onEnd, onError, onTime(cur, dur), onBuffer(bool), onSub(text) } */
  play: function (url, opts) {
    opts = opts || {};
    this.stop();
    this.url = url; this.cb = opts; this.playing = true;
    document.body.classList.add('video-on');
    var self = this;
    if (this.av) {
      var av = this.av;
      try {
        av.open(url);
        this.place(opts.rect || { x: 0, y: 0, w: 1920, h: 1080 });
        try { av.setDisplayMethod(this.aspects[this.aspectIdx]); } catch (e) { }
        av.setListener({
          onbufferingstart: function () { self.fire('onBuffer', true); },
          onbufferingcomplete: function () { self.fire('onBuffer', false); },
          onstreamcompleted: function () { self.fire('onEnd'); },
          oncurrentplaytime: function (ms) { self.fire('onTime', ms / 1000, self.duration()); },
          onerror: function (e) { self.fire('onError', e); },
          onsubtitlechange: function (dur, text) { self.fire('onSub', text); }
        });
        try { av.setStreamingProperty('ADAPTIVE_INFO', 'FIXED_MAX_RESOLUTION=7680x4320'); } catch (e) { }
        av.prepareAsync(function () {
          if (opts.start) { try { av.seekTo(opts.start * 1000); } catch (e) { } }
          av.play();
        }, function (e) { self.fire('onError', e); });
      } catch (e) { self.fire('onError', e); }
    } else {
      var v = this.surface();
      this.place(opts.rect || { x: 0, y: 0, w: 1920, h: 1080 });
      v.onended = function () { self.fire('onEnd'); };
      v.onerror = function () { self.fire('onError', v.error); };
      v.onwaiting = function () { self.fire('onBuffer', true); };
      v.onplaying = function () { self.fire('onBuffer', false); };
      v.ontimeupdate = function () { self.fire('onTime', v.currentTime, v.duration || 0); };
      v.onloadedmetadata = function () { if (opts.start) v.currentTime = opts.start; };
      v.src = url;
      var p = v.play();
      if (p && p.catch) p.catch(function () { });
    }
  },

  fire: function (name, a, b) { if (this.cb && this.cb[name]) this.cb[name](a, b); },

  stop: function () {
    if (!this.url) return;
    if (this.av) { try { this.av.stop(); this.av.close(); } catch (e) { } }
    else { var v = this.surface(); v.onerror = null; v.pause(); v.removeAttribute('src'); try { v.load(); } catch (e) { } }
    this.surface().style.display = 'none';
    this.url = null; this.playing = false; this.cb = {};
    document.body.classList.remove('video-on');
  },

  toggle: function () {
    if (!this.url) return;
    if (this.av) {
      var st = this.av.getState();
      if (st === 'PLAYING') { this.av.pause(); this.playing = false; } else { this.av.play(); this.playing = true; }
    } else {
      var v = this.surface();
      if (v.paused) { v.play(); this.playing = true; } else { v.pause(); this.playing = false; }
    }
    return this.playing;
  },

  time: function () {
    if (this.av) { try { return this.av.getCurrentTime() / 1000; } catch (e) { return 0; } }
    return this.surface().currentTime || 0;
  },
  duration: function () {
    if (this.av) { try { return this.av.getDuration() / 1000; } catch (e) { return 0; } }
    var d = this.surface().duration;
    return isFinite(d) ? d : 0;
  },
  seek: function (deltaSec) {
    if (!this.url) return;
    var dur = this.duration();
    if (!dur) return;
    var t = Math.max(0, Math.min(dur - 2, this.time() + deltaSec));
    if (this.av) { try { this.av.seekTo(Math.floor(t * 1000)); } catch (e) { } }
    else this.surface().currentTime = t;
  },

  /* ----- tracks (AVPlay only) ----- */
  tracks: function (type) {
    if (!this.av) return [];
    try {
      return this.av.getTotalTrackInfo().filter(function (t) { return t.type === type; }).map(function (t) {
        var lang = '';
        try { var x = JSON.parse(t.extra_info); lang = x.language || x.track_lang || ''; } catch (e) { }
        return { index: t.index, lang: lang };
      });
    } catch (e) { return []; }
  },
  cycleAudio: function () {
    var tr = this.tracks('AUDIO');
    if (tr.length < 2) return tr.length ? (tr[0].lang || '1') : null;
    this.audioPos = ((this.audioPos || 0) + 1) % tr.length;
    try { this.av.setSelectTrack('AUDIO', tr[this.audioPos].index); } catch (e) { }
    return (tr[this.audioPos].lang || (this.audioPos + 1)) + ' (' + (this.audioPos + 1) + '/' + tr.length + ')';
  },
  cycleSubs: function () {
    var tr = this.tracks('TEXT');
    if (!tr.length) return null;
    this.subPos = this.subPos == null ? 0 : this.subPos + 1;
    if (this.subPos >= tr.length) {
      this.subPos = null;
      try { this.av.setSilentSubtitle(true); } catch (e) { }
      return T('off');
    }
    try { this.av.setSilentSubtitle(false); this.av.setSelectTrack('TEXT', tr[this.subPos].index); } catch (e) { }
    return tr[this.subPos].lang || String(this.subPos + 1);
  },
  cycleAspect: function () {
    this.aspectIdx = (this.aspectIdx + 1) % this.aspects.length;
    if (this.av) { try { this.av.setDisplayMethod(this.aspects[this.aspectIdx]); } catch (e) { } }
    else this.surface().style.objectFit = ['contain', 'fill', 'cover'][this.aspectIdx];
    return T(['aspect_fit', 'aspect_fill', 'aspect_auto'][this.aspectIdx]);
  },

  /* TV suspends apps when sent to background: pause/resume playback */
  initVisibility: function () {
    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (!self.url || !self.av) return;
      try {
        if (document.hidden) self.av.suspend();
        else self.av.restore();
      } catch (e) { }
    });
  }
};
