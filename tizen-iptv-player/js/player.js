/*
 * Playback wrapper.
 *  - On a Samsung TV: Samsung AVPlay (webapis.avplay), which handles HLS, MPEG-TS and MP4 IPTV streams.
 *    AVPlay draws video on a plane behind the HTML layer, so the HTML area must be transparent.
 *  - In a desktop browser (development/preview): HTML5 <video>.
 *
 * Events sent to the callback: 'buffering' (true/false), 'error' (detail), 'ended'.
 */
var Player = (function () {
  'use strict';

  var mode = 'html5';
  var av = null;
  var video = null;
  var active = false;
  var emit = function () {};

  // Ignore late callbacks from AVPlay once playback was stopped.
  function guard(fn) {
    return function () {
      if (active) {
        fn.apply(null, arguments);
      }
    };
  }

  function init(container, onEvent) {
    emit = onEvent || emit;

    if (window.webapis && window.webapis.avplay) {
      mode = 'avplay';
      av = window.webapis.avplay;
      return;
    }

    mode = 'html5';
    if (container) {
      video = document.createElement('video');
      video.className = 'html5-video';
      video.setAttribute('playsinline', '');
      video.addEventListener('error', function () {
        if (active) {
          active = false;
          emit('error', 'html5');
        }
      });
      video.addEventListener('waiting', function () { if (active) { emit('buffering', true); } });
      video.addEventListener('playing', function () { if (active) { emit('buffering', false); } });
      container.appendChild(video);
    }
  }

  function getAvState() {
    try {
      return av.getState();
    } catch (e) {
      return 'NONE';
    }
  }

  function play(url, rect) {
    stop();
    active = true;

    if (mode === 'avplay') {
      try {
        av.open(url);
        av.setDisplayRect(rect.x, rect.y, rect.w, rect.h);
        av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
        av.setListener({
          onbufferingstart: guard(function () { emit('buffering', true); }),
          onbufferingcomplete: guard(function () { emit('buffering', false); }),
          onstreamcompleted: guard(function () { active = false; stop(); emit('ended'); }),
          onerror: guard(function (type) { fail(type); }),
          onbufferingprogress: function () {},
          oncurrentplaytime: function () {},
          onevent: function () {},
          onsubtitlechange: function () {},
          ondrmevent: function () {}
        });
        av.prepareAsync(
          function () {
            if (!active) { return; }
            try { av.play(); } catch (e) { fail(e); }
          },
          function (err) { fail(err); }
        );
      } catch (e) {
        fail(e);
      }
    } else {
      video.src = url;
      var promise = video.play();
      if (promise && promise.catch) {
        promise.catch(function () { /* autoplay blocked or load error; 'error' event reports it */ });
      }
    }
  }

  function fail(detail) {
    active = false;
    try {
      if (mode === 'avplay' && getAvState() !== 'NONE') {
        av.close();
      }
    } catch (e) { /* ignore */ }
    emit('error', detail);
  }

  function stop() {
    active = false;
    try {
      if (mode === 'avplay') {
        var state = getAvState();
        if (state !== 'NONE' && state !== 'IDLE') {
          av.stop();
        }
        if (state !== 'NONE') {
          av.close();
        }
      } else if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    } catch (e) { /* ignore */ }
  }

  // Keeps the AVPlay video rectangle in sync with the layout (for example on fullscreen toggle).
  function setRect(rect) {
    if (mode === 'avplay' && active) {
      try {
        av.setDisplayRect(rect.x, rect.y, rect.w, rect.h);
      } catch (e) { /* ignore */ }
    }
  }

  // Returns true when playback is now paused.
  function togglePause() {
    if (mode === 'avplay') {
      var state = getAvState();
      if (state === 'PLAYING') {
        av.pause();
        return true;
      }
      if (state === 'PAUSED' || state === 'READY') {
        av.play();
      }
      return false;
    }
    if (video) {
      if (video.paused) { video.play(); return false; }
      video.pause();
      return true;
    }
    return false;
  }

  function isActive() {
    return active;
  }

  return {
    init: init,
    play: play,
    stop: stop,
    setRect: setRect,
    togglePause: togglePause,
    isActive: isActive
  };
})();
