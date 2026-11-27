/*
 * iPTVKSA - playlists and content library.
 * Supports M3U/M3U8 playlists and Xtream Codes accounts. Everything is normalised to:
 *   section = { cats: [{ id, name, items: [item] }] }
 *   item    = { kind: 'live'|'movie'|'series', name, logo, url, id, num, epgId, ext, rating, year, plot, eps }
 */
var Playlists = {
  all: function () { return U.store.get('playlists', []); },
  save: function (list) { U.store.set('playlists', list); },
  activeId: function () { return U.store.get('activePlaylist', null); },
  active: function () {
    var id = this.activeId(), list = this.all();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || null;
  },
  setActive: function (id) { U.store.set('activePlaylist', id); },
  upsert: function (pl) {
    var list = this.all(), found = false;
    for (var i = 0; i < list.length; i++) if (list[i].id === pl.id) { list[i] = pl; found = true; }
    if (!found) { pl.id = 'p' + Date.now(); list.push(pl); }
    this.save(list);
    return pl;
  },
  remove: function (id) {
    this.save(this.all().filter(function (p) { return p.id !== id; }));
    if (this.activeId() === id) U.store.set('activePlaylist', null);
  },
  /* "http://host:port/get.php?username=u&password=p&type=m3u" -> Xtream account */
  detectXtream: function (url) {
    var m = /^(https?:\/\/[^\/]+)\/get\.php\?(.*)$/i.exec((url || '').trim());
    if (!m) return null;
    var q = {}, parts = m[2].split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    }
    if (!q.username || !q.password) return null;
    return { server: m[1], user: q.username, pass: q.password };
  }
};

var ADULT_RE = /(xxx|adult|\+18|18\+|porn|للكبار|\bsex)/i;

var Library = {
  pl: null, xt: null, account: null,
  sections: {},          // live | movie | series -> { cats }
  m3uLoaded: false,

  reset: function (pl) {
    this.pl = pl; this.sections = {}; this.account = null; this.m3uLoaded = false;
    this.xt = null;
    if (pl && pl.type === 'xtream') {
      var s = pl.server.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
      this.xt = { base: s, user: pl.user.trim(), pass: pl.pass.trim() };
    }
  },

  api: function (action, extra) {
    var x = this.xt;
    return x.base + '/player_api.php?username=' + encodeURIComponent(x.user) + '&password=' + encodeURIComponent(x.pass) +
      (action ? '&action=' + action : '') + (extra || '');
  },

  /* First load: authenticate (Xtream) or download & parse (M3U). */
  init: function (cb) {
    var self = this;
    if (!this.pl) return cb(new Error('no playlist'));
    if (this.xt) {
      U.getJSON(this.api(''), function (err, j) {
        if (err) return cb(err);
        if (!j || !j.user_info || String(j.user_info.auth) !== '1' || j.user_info.status === 'Expired') {
          var e = new Error('auth'); e.auth = true; return cb(e);
        }
        self.account = j.user_info;
        cb(null);
      });
    } else {
      U.get(this.pl.url.trim(), function (err, txt) {
        if (err) return cb(err);
        if (txt.indexOf('#EXT') < 0 && txt.indexOf('http') < 0) return cb(new Error('not m3u'));
        self.buildFromM3U(M3U.parse(txt));
        self.m3uLoaded = true;
        cb(null);
      }, 120000);
    }
  },

  /* Lazily load a section (live/movie/series). */
  load: function (kind, cb) {
    var self = this;
    if (this.sections[kind]) return cb(null, this.sections[kind]);
    if (!this.xt) { this.sections[kind] = this.sections[kind] || { cats: [] }; return cb(null, this.sections[kind]); }
    var map = {
      live: ['get_live_categories', 'get_live_streams'],
      movie: ['get_vod_categories', 'get_vod_streams'],
      series: ['get_series_categories', 'get_series']
    }[kind];
    U.getJSON(this.api(map[0]), function (err, cats) {
      if (err) return cb(err);
      U.getJSON(self.api(map[1]), function (err2, streams) {
        if (err2) return cb(err2);
        self.sections[kind] = self.buildXtream(kind, cats || [], streams || []);
        cb(null, self.sections[kind]);
      }, 120000);
    });
  },

  buildXtream: function (kind, cats, streams) {
    var byId = {}, out = [], x = this.xt, fmt = U.store.get('liveFormat', 'ts');
    for (var i = 0; i < cats.length; i++) {
      var c = { id: String(cats[i].category_id), name: cats[i].category_name || '', items: [] };
      byId[c.id] = c; out.push(c);
    }
    for (var j = 0; j < streams.length; j++) {
      var s = streams[j], it;
      if (kind === 'live') {
        it = {
          kind: 'live', id: s.stream_id, num: s.num, name: s.name || '', logo: s.stream_icon || '',
          epgId: s.epg_channel_id, url: x.base + '/live/' + x.user + '/' + x.pass + '/' + s.stream_id + '.' + fmt
        };
      } else if (kind === 'movie') {
        it = {
          kind: 'movie', id: s.stream_id, name: s.name || '', logo: s.stream_icon || '', rating: s.rating,
          ext: s.container_extension || 'mp4', added: +s.added || 0,
          url: x.base + '/movie/' + x.user + '/' + x.pass + '/' + s.stream_id + '.' + (s.container_extension || 'mp4')
        };
      } else {
        it = {
          kind: 'series', id: s.series_id, name: s.name || '', logo: s.cover || '', rating: s.rating,
          plot: s.plot, year: s.releaseDate || s.release_date || '', genre: s.genre
        };
      }
      var cat = byId[String(s.category_id)];
      if (!cat) { cat = byId._other || (byId._other = { id: '_other', name: '-', items: [] }); if (out.indexOf(cat) < 0) out.push(cat); }
      cat.items.push(it);
    }
    return { cats: out.filter(function (c) { return c.items.length; }) };
  },

  buildFromM3U: function (entries) {
    var sec = { live: {}, movie: {}, series: {} }, order = { live: [], movie: [], series: [] };
    var seriesIdx = {}, num = 0;
    function cat(kind, name) {
      name = name || '-';
      if (!sec[kind][name]) { sec[kind][name] = { id: kind + ':' + name, name: name, items: [] }; order[kind].push(name); }
      return sec[kind][name];
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], url = e.url, kind = 'live';
      if (/\/movie\//i.test(url) || /\.(mp4|mkv|avi|mov|m4v|wmv)(\?|$)/i.test(url)) kind = 'movie';
      if (/\/series\//i.test(url)) kind = 'series';
      var sm = /^(.*?)[\s._\-|]*S(\d{1,2})[\s._\-]*E(\d{1,3})/i.exec(e.name);
      if (sm && kind !== 'live') kind = 'series';
      if (kind === 'series') {
        var sName = sm ? sm[1].trim() : e.name, key = e.group + '|' + sName, s = seriesIdx[key];
        if (!s) {
          s = seriesIdx[key] = { kind: 'series', id: key, name: sName, logo: e.logo, eps: {} };
          cat('series', e.group).items.push(s);
        }
        var season = sm ? +sm[2] : 1;
        (s.eps[season] = s.eps[season] || []).push({
          kind: 'episode', name: e.name, num: sm ? +sm[3] : s.eps[season].length + 1, url: url, logo: e.logo, season: season
        });
      } else {
        var it = { kind: kind, id: url, name: e.name, logo: e.logo, url: url, epgId: e.tvgId };
        if (kind === 'live') it.num = ++num;
        cat(kind, e.group).items.push(it);
      }
    }
    for (var k in sec) {
      this.sections[k] = { cats: order[k].map(function (n) { return sec[k][n]; }) };
    }
  },

  /* Series episodes (Xtream loads them on demand). -> cb(err, { info, seasons: {n: [ep]} }) */
  seriesInfo: function (s, cb) {
    if (s.eps) return cb(null, { info: s, seasons: s.eps });
    var x = this.xt;
    U.getJSON(this.api('get_series_info', '&series_id=' + s.id), function (err, j) {
      if (err) return cb(err);
      var seasons = {}, eps = (j && j.episodes) || {};
      for (var sn in eps) {
        seasons[sn] = (eps[sn] || []).map(function (e) {
          var ext = e.container_extension || 'mp4';
          return {
            kind: 'episode', id: e.id, name: e.title || '', num: +e.episode_num, season: +sn,
            logo: (e.info && e.info.movie_image) || s.logo, plot: e.info && e.info.plot,
            url: x.base + '/series/' + x.user + '/' + x.pass + '/' + e.id + '.' + ext
          };
        });
      }
      var info = (j && j.info) || {};
      cb(null, { info: { plot: info.plot || s.plot, year: info.releaseDate || s.year, rating: info.rating || s.rating, genre: info.genre }, seasons: seasons });
    });
  },

  movieInfo: function (m, cb) {
    if (!this.xt) return cb(null, {});
    U.getJSON(this.api('get_vod_info', '&vod_id=' + m.id), function (err, j) {
      if (err || !j) return cb(null, {});
      var i = j.info || {};
      cb(null, { plot: i.plot || i.description, year: i.releasedate || i.year, rating: i.rating, duration: i.duration, genre: i.genre, backdrop: (i.backdrop_path && i.backdrop_path[0]) || i.cover_big });
    });
  },

  /* Now / next programmes for a live channel (Xtream only). */
  epg: function (ch, cb) {
    if (!this.xt || !ch.id) return cb(null, []);
    U.getJSON(this.api('get_short_epg', '&stream_id=' + ch.id + '&limit=4'), function (err, j) {
      if (err || !j || !j.epg_listings) return cb(null, []);
      cb(null, j.epg_listings.map(function (p) {
        return {
          title: U.b64(p.title), desc: U.b64(p.description),
          start: new Date((+p.start_timestamp) * 1000), end: new Date((+p.stop_timestamp) * 1000)
        };
      }));
    });
  },

  allItems: function (kind) {
    var s = this.sections[kind], out = [];
    if (!s) return out;
    for (var i = 0; i < s.cats.length; i++) out = out.concat(s.cats[i].items);
    return out;
  },
  isAdult: function (cat) { return ADULT_RE.test(cat.name || ''); }
};

/* ---------- M3U parser ---------- */
var M3U = {
  parse: function (text) {
    var lines = text.split(/\r?\n/), out = [], cur = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (line.indexOf('#EXTINF') === 0) {
        cur = this.extinf(line);
      } else if (line.indexOf('#EXTGRP:') === 0) {
        if (cur && !cur.group) cur.group = line.substr(8).trim();
      } else if (line.charAt(0) !== '#') {
        if (!cur) cur = { name: line, group: '', logo: '' };
        cur.url = line;
        out.push(cur);
        cur = null;
      }
    }
    return out;
  },
  extinf: function (line) {
    var attrs = {}, re = /([\w\-]+)="([^"]*)"/g, m, inQ = false, comma = -1;
    while ((m = re.exec(line))) attrs[m[1].toLowerCase()] = m[2];
    for (var i = 8; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { comma = i; break; }
    }
    var name = comma >= 0 ? line.substr(comma + 1).trim() : '';
    return {
      name: name || attrs['tvg-name'] || '', group: attrs['group-title'] || '',
      logo: attrs['tvg-logo'] || '', tvgId: attrs['tvg-id'] || ''
    };
  }
};

/* ---------- favorites, history, resume positions (per playlist) ---------- */
var UserData = {
  key: function (k) { return k + '.' + (Library.pl ? Library.pl.id : 'none'); },
  favs: function () { return U.store.get(this.key('favs'), []); },
  isFav: function (it) {
    var f = this.favs();
    for (var i = 0; i < f.length; i++) if (f[i].kind === it.kind && String(f[i].id) === String(it.id)) return true;
    return false;
  },
  toggleFav: function (it) {
    var f = this.favs(), was = this.isFav(it);
    if (was) f = f.filter(function (x) { return !(x.kind === it.kind && String(x.id) === String(it.id)); });
    else f.unshift(UserData.slim(it));
    U.store.set(this.key('favs'), f);
    U.toast(T(was ? 'fav_removed' : 'fav_added'));
    return !was;
  },
  favsOf: function (kind) { return this.favs().filter(function (x) { return x.kind === kind; }); },
  slim: function (it) {
    var o = {}, keys = ['kind', 'id', 'name', 'logo', 'url', 'num', 'epgId', 'rating', 'year', 'plot', 'ext', 'season', 'seriesName'];
    for (var i = 0; i < keys.length; i++) if (it[keys[i]] != null) o[keys[i]] = it[keys[i]];
    return o;
  },
  /* resume positions + recently watched */
  progress: function () { return U.store.get(this.key('progress'), {}); },
  getPos: function (url) { var p = this.progress()[url]; return p ? p.pos : 0; },
  setPos: function (it, pos, dur) {
    var p = this.progress();
    if (!dur || pos < 30 || pos > dur * 0.95) delete p[it.url];
    else { var s = this.slim(it); s.pos = pos; s.dur = dur; s.t = Date.now(); p[it.url] = s; }
    var keys = Object.keys(p).sort(function (a, b) { return p[b].t - p[a].t; });
    var trimmed = {};
    for (var i = 0; i < Math.min(60, keys.length); i++) trimmed[keys[i]] = p[keys[i]];
    U.store.set(this.key('progress'), trimmed);
  },
  continueList: function () {
    var p = this.progress();
    return Object.keys(p).map(function (k) { return p[k]; }).sort(function (a, b) { return b.t - a.t; });
  },
  recentLive: function () { return U.store.get(this.key('recentLive'), []); },
  addRecentLive: function (ch) {
    var r = this.recentLive().filter(function (x) { return String(x.id) !== String(ch.id); });
    r.unshift(this.slim(ch));
    U.store.set(this.key('recentLive'), r.slice(0, 30));
  },
  clearHistory: function () {
    U.store.set(this.key('progress'), {});
    U.store.set(this.key('recentLive'), []);
  }
};
