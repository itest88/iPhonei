/* Samsung TV remote key codes and media-key registration. */
var KEY = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  ENTER: 13,
  BACK: 10009,       // RETURN / Back button on Samsung remotes
  EXIT: 10182,       // EXIT button (treated like Back)
  PLAY: 415,
  PAUSE: 19,
  PLAY_PAUSE: 10252,
  STOP: 413,
  CH_UP: 427,
  CH_DOWN: 428,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406
};

var Keys = (function () {
  'use strict';

  // Keys that the system may otherwise keep for itself. Each one is registered
  // separately so that a key unsupported on a given TV model does not block the rest.
  var MEDIA_KEYS = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'ChannelUp', 'ChannelDown'];

  function register() {
    if (!window.tizen || !window.tizen.tvinputdevice) {
      return; // running in a desktop browser
    }
    for (var i = 0; i < MEDIA_KEYS.length; i++) {
      try {
        window.tizen.tvinputdevice.registerKey(MEDIA_KEYS[i]);
      } catch (e) { /* not supported on this model */ }
    }
  }

  // Digit keys: top row 48-57, numeric keypad 96-105.
  function digitOf(code) {
    if (code >= 48 && code <= 57) { return code - 48; }
    if (code >= 96 && code <= 105) { return code - 96; }
    return -1;
  }

  return { register: register, digitOf: digitOf };
})();
