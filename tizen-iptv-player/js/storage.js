/* Small wrapper around localStorage. Every access is guarded: storage can be unavailable. */
var Store = (function () {
  'use strict';

  var PREFIX = 'iptvplayer.';

  function get(key, fallback) {
    try {
      var value = window.localStorage.getItem(PREFIX + key);
      return value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  function set(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, String(value));
    } catch (e) { /* ignore: storage full or blocked */ }
  }

  function remove(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch (e) { /* ignore */ }
  }

  return { get: get, set: set, remove: remove };
})();
