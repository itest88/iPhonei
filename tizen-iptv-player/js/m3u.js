/*
 * Minimal M3U / M3U8 playlist parser. ES5 only (Tizen 5.5 browser).
 *
 *   #EXTINF:-1 tvg-logo="..." group-title="News",Channel name
 *   http://server/stream.m3u8
 */
var M3U = (function () {
  'use strict';

  var ATTR_RE = /([A-Za-z0-9_-]+)="([^"]*)"/g;

  // Split "-1 attr=\"x\",Name" at the first comma that is not inside quotes.
  function splitInfo(body) {
    var inQuotes = false;
    for (var i = 0; i < body.length; i++) {
      var ch = body.charAt(i);
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        return { attrs: body.substring(0, i), name: body.substring(i + 1).trim() };
      }
    }
    return { attrs: body, name: '' };
  }

  function parseAttrs(text) {
    var attrs = {};
    var m;
    ATTR_RE.lastIndex = 0;
    while ((m = ATTR_RE.exec(text)) !== null) {
      attrs[m[1].toLowerCase()] = m[2];
    }
    return attrs;
  }

  function isStreamUrl(url) {
    return /^https?:\/\/\S+$/i.test(url);
  }

  function parse(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var channels = [];
    var pending = null;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) {
        continue;
      }

      if (line.indexOf('#EXTINF') === 0) {
        var colon = line.indexOf(':');
        var parts = splitInfo(colon >= 0 ? line.substring(colon + 1) : '');
        var attrs = parseAttrs(parts.attrs);
        pending = {
          name: parts.name || attrs['tvg-name'] || '',
          logo: attrs['tvg-logo'] || '',
          group: attrs['group-title'] || 'Other'
        };
      } else if (line.charAt(0) === '#') {
        // #EXTM3U, #EXTVLCOPT and other directives are ignored.
        continue;
      } else {
        if (isStreamUrl(line)) {
          channels.push({
            name: (pending && pending.name) || line,
            logo: pending ? pending.logo : '',
            group: pending ? pending.group : 'Other',
            url: line
          });
        }
        pending = null;
      }
    }
    return channels;
  }

  return { parse: parse };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = M3U;
}
