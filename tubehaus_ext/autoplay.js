// TubeHaus kiosk autoplay content script.
// Plays ONLY the DJ ICEK' RECORDS channel (@DJICEKTV), starting with the most
// popular videos and walking down the channel's own catalogue by view count.
// It never uses the player's "Next" button (that advances to other channels)
// and disables the player's own autoplay for the same reason. Playback position
// is persisted in sessionStorage so a full page load resumes the sequence.
(function () {
  'use strict';

  var CHANNEL_ID = 'UCtqJjb-miZrlCYrQq4iXfgQ'; // @DJICEKTV
  var CHANNEL_PATH = '/channel/' + CHANNEL_ID;
  var API = '/api/v1/channels/' + CHANNEL_ID;
  var Q_KEY = 'th_queue';
  var QI_KEY = 'th_qi';
  var QTS_KEY = 'th_queue_ts';
  var QCH_KEY = 'th_queue_ch';
  var MAX_AGE = 1 * 60 * 60 * 1000; // refresh full catalogue every 1 h (was 6 h) so new uploads appear sooner — the channel adds songs regularly and the kiosk should play them without a long wait

  var queue = [];      // [{id, views}] sorted by views desc
  var qi = 0;          // current index into queue
  var idSet = {};      // membership test: only this channel's ids
  var lastEnded = false;
  var lastAdvance = 0;
  var lastSkip = 0;
  var lastTime = -1;
  var lastProgress = Date.now();
  var lastVidId = null;
  var watchNoVideoSince = 0;
  var stallNudged = false;
  var kioskVol = 0.8;   // software volume 0..1 (driven by TV remote via CEC)
  var kioskMute = false;

  function curVideoId() {
    try {
      var v = new URLSearchParams(location.search).get('v');
      if (v) return v;
    } catch (e) {}
    var el = document.querySelector('video');
    if (el) {
      var src = el.currentSrc || el.src || '';
      var m = src.match(/\/vi\/([^\/]+)\//) || src.match(/[?&]v=([^&]+)/);
      if (m) return m[1];
    }
    return null;
  }

  function findVideo() {
    return document.querySelector('video') ||
      document.querySelector('#movie_player video') ||
      document.querySelector('.html5-video-player video');
  }

  function isWatchPage() { return location.pathname.indexOf('/watch') === 0; }

  function save() {
    try {
      sessionStorage.setItem(Q_KEY, JSON.stringify(queue));
      sessionStorage.setItem(QI_KEY, String(qi));
      sessionStorage.setItem(QTS_KEY, String(Date.now()));
      sessionStorage.setItem(QCH_KEY, CHANNEL_ID);
    } catch (e) {}
  }

  function loadStored() {
    try {
      var ch = sessionStorage.getItem(QCH_KEY);
      if (ch && ch !== CHANNEL_ID) return false; // cache from another channel
      var ts = parseInt(sessionStorage.getItem(QTS_KEY) || '0', 10);
      var q = JSON.parse(sessionStorage.getItem(Q_KEY) || '[]');
      var i = parseInt(sessionStorage.getItem(QI_KEY) || '0', 10);
      if (q && q.length && isFinite(i)) {
        queue = q; qi = ((i % q.length) + q.length) % q.length;
        rebuildSet();
        return Date.now() - ts < MAX_AGE; // fresh enough
      }
    } catch (e) {}
    return false;
  }

  function rebuildSet() {
    idSet = {};
    for (var i = 0; i < queue.length; i++) idSet[queue[i].id] = true;
  }

  // Walk the channel's full catalogue via the /videos tab continuations (the channel
  // endpoint only returns the latest ~25). Sorts every video by view count so the kiosk
  // plays the most popular songs across the channel's whole history, not just new uploads.
  function fetchQueue(cb) {
    function views(v) { try { return parseInt(v.viewCount || 0, 10) || 0; } catch (e) { return 0; } }
    var all = [], pages = 0, MAX_PAGES = 60; // 1.7K videos / 30 per page ~= 57 pages
    function page(url, retry) {
      fetch(url, { cache: 'no-cache' })
        .then(function (r) {
          if (r.status === 429 && !retry) { setTimeout(function () { page(url, true); }, 3000); return; }
          return r.json();
        })
        .then(function (d) {
          var vids = (d && (d.videos || d.latestVideos)) || [];
          vids = vids.filter(function (v) { return v && v.videoId; });
          all = all.concat(vids);
          pages++;
          var cont = d && d.continuation;
          if (cont && pages < MAX_PAGES) {
            // small gap so 57 pages + other API calls stay under the per-minute rate limit
            setTimeout(function () { page(API + '/videos?continuation=' + encodeURIComponent(cont)); }, 400);
          } else {
            finish();
          }
        })
        .catch(function () { finish(); });
    }
    function finish() {
      all = all.filter(function (v) { return v && v.videoId; })
               .sort(function (a, b) { return views(b) - views(a); });
      if (all.length) {
        queue = all.map(function (v) { return { id: v.videoId, views: views(v) }; });
        if (qi >= queue.length) qi = 0;
        rebuildSet();
        save();
      }
      cb && cb();
    }
    page(API + '/videos');
  }

  // In-SPA navigation: click a real link so the app's router (navigate) loads the page without a
  // full reload (no ~1 s re-init stutter between videos). If nothing intercepts it, the browser
  // follows the href as a normal navigation, so it is a safe fallback.
  function nav(href) {
    try {
      var a = document.createElement('a');
      a.href = href;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      a.remove();
    } catch (e) { location.replace(href); }
  }

  function goIndex(i) {
    if (!queue.length) return;
    qi = ((i % queue.length) + queue.length) % queue.length;
    save();
    prefetchNext();
    nav('/watch?v=' + queue[qi].id);
  }

  // Warm the next video's watch page so the transition has less buffering. The SPA
  // router fetches the page HTML on navigation; a <link rel=prefetch> makes the
  // browser fetch it in the background now, so the next advance starts faster.
  var prefetchedId = null;
  function prefetchNext() {
    try {
      var ni = (qi + 1) % queue.length;
      var nid = queue[ni] && queue[ni].id;
      if (!nid || nid === prefetchedId) return;
      prefetchedId = nid;
      var l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = '/watch?v=' + nid;
      l.as = 'document';
      (document.head || document.documentElement).appendChild(l);
    } catch (e) {}
  }

  function enforceAudio(v) {
    if (!v) return;
    if (v.muted !== kioskMute) v.muted = kioskMute;
    if (Math.abs(v.volume - kioskVol) > 0.01) v.volume = kioskVol;
  }

  // Pull the software volume set by the TV remote (CEC bridge on :8765).
  var osdEl = null, osdTimer = null;
  function showOSD() {
    try {
      if (!osdEl || !osdEl.isConnected) {
        osdEl = document.createElement('div');
        osdEl.id = 'th-osd';
        osdEl.style.cssText = 'position:fixed;top:24px;left:50%;transform:translateX(-50%);' +
          'z-index:2147483647;background:rgba(0,0,0,.72);color:#fff;padding:10px 18px;border-radius:10px;' +
          'font:600 20px system-ui,sans-serif;display:flex;align-items:center;gap:12px;pointer-events:none;' +
          'opacity:0;transition:opacity .2s';
        (document.body || document.documentElement).appendChild(osdEl);
      }
      var pct = kioskMute ? 0 : Math.round(kioskVol * 100);
      var label = kioskMute ? 'Muted' : 'Volume ' + pct + '%';
      osdEl.innerHTML = '<span>' + label + '</span>' +
        '<span style="display:inline-block;width:140px;height:8px;background:#555;border-radius:4px;overflow:hidden">' +
        '<span style="display:block;height:100%;width:' + pct + '%;background:#fff"></span></span>';
      osdEl.style.opacity = '1';
      clearTimeout(osdTimer);
      osdTimer = setTimeout(function () { if (osdEl) osdEl.style.opacity = '0'; }, 1200);
    } catch (e) {}
  }

  function pollVolume() {
    try {
      fetch('http://localhost:8765/volume', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var nv = (typeof d.vol === 'number') ? Math.max(0, Math.min(1, d.vol / 100)) : kioskVol;
          var nm = !!d.mute;
          if (nv !== kioskVol || nm !== kioskMute) {
            kioskVol = nv;
            kioskMute = nm;
            showOSD();
            syncVolumeToSettings(nv, nm);
          }
        })
        .catch(function () {});
    } catch (e) {}
  }

  function syncVolumeToSettings(vol, muted) {
    try {
      var s = JSON.parse(localStorage.getItem('yt.settings') || '{}');
      s.volume = vol;
      s.muted = muted;
      localStorage.setItem('yt.settings', JSON.stringify(s));
    } catch (e) {}
  }

  function applySettings() {
    try {
      var s = JSON.parse(localStorage.getItem('yt.settings') || '{}');
      s.autoplay = false;      // do NOT let the player jump to other channels
      s.autoplayNext = false;
      s.calm = true;           // no Shorts / recommendations / trending
      s.miniplayer = false;    // never shrink to a corner player
      s.quality = '720';       // hard cap: the Pi 4 decodes 720p H.264 in hardware (buttery smooth)
      s.buffer = 45;           // lean read-ahead: the server is local, 45 s is plenty (less RAM/swap)
      s.dearrow = false;       // kiosk jukebox: no per-video DeArrow title/thumbnail fetches
      s.heatmap = false;       // no "most replayed" data to fetch/draw
      s.smart = false;         // no "at a glance" analysis per video
      s.sponsor = true;        // skip outro/music-offtopic segments so songs flow into each other
      s.sponsorCats = ['sponsor', 'outro', 'music_offtopic']; // skip end-screen outros on music videos
      s.ambient = true;        // ambient mode: soft glow of the video's colours behind it (1 draw/s, dark theme, <=1440p — cheap on the Pi, looks great for a music jukebox)
      s.mediaSession = true;   // lock-screen / Bluetooth remote media keys (play/pause/next) work
      s.theme = 'dark';        // dark UI: ambient mode only renders in the dark theme, and a dark room suits a music jukebox
      s.nativeIphone = false;  // use Shaka player instead of native HLS
      s.dataSaver = false;     // don't limit quality
      localStorage.setItem('yt.settings', JSON.stringify(s));
    } catch (e) {}
  }

  // Force the video player to fill the whole screen (kiosk): the player's own
  // .fs class is toggled off unless it is in real fullscreen, so pin it with CSS.
  function injectFullscreenStyle() {
    if (document.getElementById('th-fs-style')) return;
    var st = document.createElement('style');
    st.id = 'th-fs-style';
    st.textContent =
      '.ytp{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;' +
      'z-index:2147483647!important;background:#000!important;margin:0!important;padding:0!important}' +
      '.ytp video{width:100%!important;height:100%!important;object-fit:contain!important}' +
      '.ytp-top,.ytp-end{display:none!important}' +
      'html,body{background:#000!important;overflow:hidden!important}';
    (document.head || document.documentElement).appendChild(st);
  }

  function setQuality() {
    try {
      var p = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
      // Cap at 720p: the Pi is under-volted and 1080p decode draws enough extra
      // power to cause brownouts/stutter. 720p halves decode load for smoother
      // playback. (Revert to 'highres'/'highres' if 1080p is wanted.)
      if (p && p.setPlaybackQualityRange) p.setPlaybackQualityRange('medium', 'hd720');
      if (p && p.setPlaybackQuality) p.setPlaybackQuality('hd720');
    } catch (e) {}
  }

  function advance() {
    var now = Date.now();
    if (now - lastAdvance < 4000) return;
    lastAdvance = now;
    goIndex(qi + 1); // next most-popular video in THIS channel
  }

  // Skip a video that failed to load (removed / region-blocked / error) so the
  // kiosk moves on instead of reload-looping on a dead video.
  function skipNext() {
    var now = Date.now();
    if (now - lastSkip < 2500) return;
    lastSkip = now;
    goIndex(qi + 1);
  }

  function check() {
    injectFullscreenStyle();
    // Ensure we have a catalogue.
    if (!queue.length) {
      if (loadStored()) { check(); return; }
      fetchQueue(function () { setTimeout(check, 5000); }); // back off if empty
      return;
    }

    var id = curVideoId();

    if (isWatchPage()) {
      // If the loaded video is not one of this channel's, bounce back.
      if (id && !idSet[id]) { goIndex(qi); return; }

      // Reset per-video tracking when the video changes (navigation / advance),
      // so a fresh video is not judged against the previous one's stall timer.
      if (id !== lastVidId) {
        lastVidId = id;
        lastTime = -1;
        lastProgress = Date.now();
        watchNoVideoSince = 0;
        lastEnded = false;
        stallNudged = false;
      }

      var v = findVideo();
      if (!v) {
        // Player crashed / never rendered a <video>: reload after 10s.
        if (!watchNoVideoSince) watchNoVideoSince = Date.now();
        if (Date.now() - watchNoVideoSince > 10000) { location.reload(); return; }
        setTimeout(check, 1500); return;
      }
      watchNoVideoSince = 0;

      // Skip videos that errored (removed / region-blocked / decode failure).
      var errEl = document.querySelector('.ytp-err.show');
      if (v.error || errEl) { skipNext(); return; }

      enforceAudio(v);

      if (v.ended) {
        if (!lastEnded) { lastEnded = true; advance(); }
        return;
      }
      lastEnded = false;

      if (v.paused) {
        if (v.currentTime > 0 || curVideoId()) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        }
        return;
      }

      // Playing: detect a stalled stream and recover fast so playback does not
      // visibly freeze. A play() nudge is a no-op when already playing, so try it
      // early (4s frozen); only skip to the next video if still frozen after it.
      // A still-loading buffer (readyState < 3) gets a longer grace window.
      prefetchNext(); // keep the next video's page warm for a seamless transition
      if (v.currentTime !== lastTime) {
        lastTime = v.currentTime;
        lastProgress = Date.now();
        stallNudged = false;
      } else {
        var stalled = Date.now() - lastProgress;
        var buffering = v.readyState < 3; // HAVE_FUTURE_DATA not reached yet
        if (buffering) {
          if (stalled > 5000) skipNext(); // loading forever: move on (was 20s — too long a freeze)
        } else if (stalled > 3000 && !stallNudged) {
          stallNudged = true; // nudge early, then give it a short grace window
          lastProgress = Date.now();
          var np = v.play();
          if (np && np.catch) np.catch(function () {});
        } else if (stalled > 6000) {
          skipNext(); // still frozen after the nudge: dead stream, move on
        }
      }
      return;
    }

    // Not on a watch page (i.e. the channel launch page): always start from
    // the most popular video. Video-to-video reloads stay on /watch, so the
    // running order is preserved across those.
    qi = 0;
    save();
    goIndex(0);
  }

  applySettings();
  injectFullscreenStyle();
  loadStored();
  // Start playback monitoring immediately so the video is not blocked behind the
  // full-catalogue fetch. fetchQueue runs in the background (deferred to idle) so
  // its 57-page walk never stalls the main thread / video start on a fresh session.
  setTimeout(check, 1500);
  setInterval(check, 1500);
  setInterval(pollVolume, 3000);
  function backgroundFetch() {
    if (!queue.length) fetchQueue();
    setInterval(function () { fetchQueue(); }, MAX_AGE);
  }
  if (window.requestIdleCallback) requestIdleCallback(backgroundFetch, { timeout: 3000 });
  else setTimeout(backgroundFetch, 3000);

  // If a reload happened, make sure we resume at the stored index.
  addEventListener('load', function () { setTimeout(check, 1000); });

  // Periodic safety reload to curb renderer memory growth on long uptimes.
  // 1 h (not 2): the under-volted Pi swaps sooner, so a tighter reload keeps the
  // renderer's heap lean and playback smooth over days of uptime.
  setTimeout(function () { location.reload(); }, 60 * 60 * 1000);
})();