// TubeHaus kiosk autoplay content script.
// Plays a playlist of YouTube channels, one after another. For each channel it
// walks the channel's full catalogue by view count and plays the most popular
// videos first. It never uses the player's "Next" button and disables the
// player's own autoplay. Playback position and channel index persist across
// reloads via sessionStorage so the kiosk resumes the sequence.
// TV remote volume keys (HDMI-CEC) are read from cec_volume.py on :8765 and
// applied to the <video> element and persisted to yt.settings.
(function () {
  'use strict';

  // Playlist of channels to autoplay, in order. Add private / public channel IDs here.
  var CHANNEL_IDS = [
    'UCtqJjb-miZrlCYrQq4iXfgQ', // @DJICEKTV (default / private channel)
  ];
  var START_CHANNEL = 0; // index into CHANNEL_IDS to begin with
  var MAX_AGE = 1 * 60 * 60 * 1000; // refresh full catalogue every 1 h

  var queue = [];      // current channel's queue [{id, views}] sorted by views desc
  var qi = 0;          // current index into current channel's queue
  var idSet = {};      // membership test: only this channel's ids
  var channelIdx = START_CHANNEL;
  var lastEnded = false;
  var lastAdvance = 0;
  var lastSkip = 0;
  var lastTime = -1;
  var lastProgress = Date.now();
  var lastVidId = null;
  var watchNoVideoSince = 0;
  var stallNudged = false;
  var kioskVol = 0.8;
  var kioskMute = false;

  function channelId() { return CHANNEL_IDS[channelIdx] || CHANNEL_IDS[0]; }
  function channelPath() { return '/channel/' + channelId(); }
  function apiUrl() { return '/api/v1/channels/' + channelId(); }

  function qKey() { return 'th_queue:' + channelId(); }
  function qiKey() { return 'th_qi:' + channelId(); }
  function qtsKey() { return 'th_queue_ts:' + channelId(); }
  function qchKey() { return 'th_queue_ch:' + channelId(); }
  function cidxKey() { return 'th_channel_idx'; }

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
      sessionStorage.setItem(qKey(), JSON.stringify(queue));
      sessionStorage.setItem(qiKey(), String(qi));
      sessionStorage.setItem(qtsKey(), String(Date.now()));
      sessionStorage.setItem(qchKey(), channelId());
      sessionStorage.setItem(cidxKey(), String(channelIdx));
    } catch (e) {}
  }

  function loadStored() {
    try {
      var ch = sessionStorage.getItem(qchKey());
      if (ch && ch !== channelId()) return false;
      var ts = parseInt(sessionStorage.getItem(qtsKey()) || '0', 10);
      var q = JSON.parse(sessionStorage.getItem(qKey()) || '[]');
      var i = parseInt(sessionStorage.getItem(qiKey()) || '0', 10);
      var ci = parseInt(sessionStorage.getItem(cidxKey()) || String(START_CHANNEL), 10);
      if (ci >= 0 && ci < CHANNEL_IDS.length) channelIdx = ci;
      if (q && q.length && isFinite(i)) {
        queue = q; qi = ((i % q.length) + q.length) % q.length;
        rebuildSet();
        return Date.now() - ts < MAX_AGE;
      }
    } catch (e) {}
    return false;
  }

  function rebuildSet() {
    idSet = {};
    for (var i = 0; i < queue.length; i++) idSet[queue[i].id] = true;
  }

  function advanceChannel() {
    channelIdx = (channelIdx + 1) % CHANNEL_IDS.length;
    qi = 0;
    save();
  }

  function fetchQueue(cb) {
    function views(v) { try { return parseInt(v.viewCount || 0, 10) || 0; } catch (e) { return 0; } }
    var all = [], pages = 0, MAX_PAGES = 60;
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
            setTimeout(function () { page(apiUrl() + '/videos?continuation=' + encodeURIComponent(cont)); }, 400);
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
    page(apiUrl() + '/videos');
  }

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

  function goNextChannel() {
    advanceChannel();
    if (!queue.length) {
      if (loadStored()) { check(); return; }
      fetchQueue(function () { setTimeout(check, 5000); });
      return;
    }
    goIndex(0);
  }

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
          var tr = d.track;
          if (tr === "next") { advance(); }
          else if (tr === "prev") { goIndex(qi - 1); }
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
      s.autoplay = false;
      s.autoplayNext = false;
      s.calm = true;
      s.miniplayer = false;
      s.quality = '720';
      s.buffer = 45;
      s.dearrow = false;
      s.heatmap = false;
      s.smart = false;
      s.sponsor = true;
      s.sponsorCats = ['sponsor', 'outro', 'music_offtopic'];
      s.ambient = true;
      s.mediaSession = true;
      s.theme = 'dark';
      s.nativeIphone = false;
      s.dataSaver = false;
      localStorage.setItem('yt.settings', JSON.stringify(s));
    } catch (e) {}
  }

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
      if (p && p.setPlaybackQualityRange) p.setPlaybackQualityRange('medium', 'hd720');
      if (p && p.setPlaybackQuality) p.setPlaybackQuality('hd720');
    } catch (e) {}
  }

  function advance() {
    var now = Date.now();
    if (now - lastAdvance < 4000) return;
    lastAdvance = now;
    goIndex(qi + 1);
  }

  function skipNext() {
    var now = Date.now();
    if (now - lastSkip < 2500) return;
    lastSkip = now;
    goIndex(qi + 1);
  }

  function check() {
    injectFullscreenStyle();
    if (!queue.length) {
      if (loadStored()) { check(); return; }
      fetchQueue(function () { setTimeout(check, 5000); });
      return;
    }

    var id = curVideoId();

    if (isWatchPage()) {
      if (id && !idSet[id]) { goIndex(qi); return; }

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
        if (!watchNoVideoSince) watchNoVideoSince = Date.now();
        if (Date.now() - watchNoVideoSince > 10000) { location.reload(); return; }
        setTimeout(check, 1500); return;
      }
      watchNoVideoSince = 0;

      var errEl = document.querySelector('.ytp-err.show');
      if (v.error || errEl) { skipNext(); return; }

      enforceAudio(v);

      if (v.ended) {
        if (!lastEnded) { lastEnded = true; goNextChannel(); }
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

      prefetchNext();
      if (v.currentTime !== lastTime) {
        lastTime = v.currentTime;
        lastProgress = Date.now();
        stallNudged = false;
      } else {
        var stalled = Date.now() - lastProgress;
        var buffering = v.readyState < 3;
        if (buffering) {
          if (stalled > 5000) skipNext();
        } else if (stalled > 3000 && !stallNudged) {
          stallNudged = true;
          lastProgress = Date.now();
          var np = v.play();
          if (np && np.catch) np.catch(function () {});
        } else if (stalled > 6000) {
          skipNext();
        }
      }
      return;
    }

    qi = 0;
    save();
    goIndex(0);
  }

  applySettings();
  injectFullscreenStyle();
  loadStored();
  setTimeout(check, 1500);
  setInterval(check, 1500);
  setInterval(pollVolume, 3000);
  function backgroundFetch() {
    if (!queue.length) fetchQueue();
    setInterval(function () { fetchQueue(); }, MAX_AGE);
  }
  if (window.requestIdleCallback) requestIdleCallback(backgroundFetch, { timeout: 3000 });
  else setTimeout(backgroundFetch, 3000);

  addEventListener('load', function () { setTimeout(check, 1000); });

  setTimeout(function () { location.reload(); }, 60 * 60 * 1000);
})();
