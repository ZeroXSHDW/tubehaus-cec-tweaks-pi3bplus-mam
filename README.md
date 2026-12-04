# TubeHaus Pi Kiosk — Personal Preferences (PRIVATE)

This repo stores your **personal kiosk preferences** — channel list, theme, quality settings, CEC device name, etc. It is **not** the installable tweak set.

The installable tweaks live in the public repo: **https://github.com/ZeroXSHDW/tubehaus**

## Supported Pi models

Pi 4, Pi 5, Pi 3 B+, Pi 3, Zero 2 W, CM4 — `deploy/config/pi-detect.sh` auto-detects the model, HDMI output name, ALSA card, and memory, then `deploy/config/xinitrc` applies per-family Chromium flags. The same config works on any Pi.

## Personal Preferences

Edit `user-config/preferences.env` for your setup:

| Setting | Description | Default |
|---------|-------------|---------|
| `CHANNEL_IDS` | YouTube channel IDs to autoplay, comma-separated | `UCtqJjb-miZrlCYrQq4iXfgQ` |
| `KIOSK_THEME` | Dashboard theme: `dark` \| `glass` \| `minimal` | `glass` |
| `MAX_HEIGHT` | Max video height (720 for Pi 4 hardware decode) | `720` |
| `CEC_AUTO_STANDBY_MIN` | Auto TV standby after N min idle (0 = disabled) | `30` |
| `CEC_NAME` | CEC device name advertised to TV | `TubeHaus` |

## Demo Video

[![Kiosk Demo — DJ ICEK playing with CEC remote control](https://img.youtube.com/vi/demo/0.jpg)](demo/tubehaus-demo.mp4)

15-second recording of the Pi 4 kiosk playing the DJ ICEK channel with the CEC TV remote controlling volume, navigation, and playback.

## Upstream Reference

- **Original TubeHaus:** https://github.com/biolend83/tubehaus
- **Installable tweaks (public):** https://github.com/ZeroXSHDW/tubehaus
- **Base commit:** `75e29e2` (Retry resume bars for cards whose position batch failed #221)

---

## Changes Summary

| Area | Files | Key Changes |
|------|-------|-------------|
| **CEC Volume** | `tubehaus_ext/autoplay.js`, `web/y/player.js`, `cec_volume.py`, `deploy/tubehaus-cec-volume.service` | Sync TV remote volume to TubeHaus settings, persist across videos; CEC daemon + systemd service |
| **Channel Playlist** | `tubehaus_ext/autoplay.js` | Autoplay across multiple channels (CHANNEL_IDS), cycling through each channel's catalogue |
| **Universal Remotes** | `cec_volume.py` | Configurable CEC key map (CEC_KEY_MAP), volume/track/play-pause/navigation/power control, debug logging of unknown codes |
| **TV Remote Navigation** | `cec_volume.py`, `tubehaus_ext/autoplay.js` | CEC up/down/left/right/select/back/home dispatched as keyboard events to navigate TubeHaus UI |
| **TV Auto-Connect** | `deploy/config/cec-auto-connect.sh` | Auto-detect CEC adapter, udev rules, input switching on power-on, systemd override |
| **Input Switching** | `cec_volume.py`, `tubehaus_ext/autoplay.js` | Switch TV input to Pi on video start and TV power-on (CEC Image View On) |
| **CEC API** | `cec_volume.py` | POST /volume/set, /action/{next,prev,play_pause,up,down,left,right,select,back,home,info}, /input/switch, /power/off, /now-playing, /device/list, /channel/switch; GET /volume, /health (with action + power_on), /status (aggregate incl. now_playing + settings), /settings (GET/POST kiosk config) |
| **Auto-Standby** | `cec_volume.py` | Auto TV standby after N min of no CEC activity (CEC_AUTO_STANDBY_MIN env var, overridable via /settings auto_standby_minutes) |
| **Now Playing API** | `cec_volume.py`, `tubehaus_ext/autoplay.js` | Extension sends now-playing info to bridge; dashboard displays title/channel/progress |
| **Settings API** | `cec_volume.py` | GET/POST /settings: channel_ids, auto_standby_minutes, channel_rotate_videos/minutes, history_size, pending_channel; persisted to state file; auto_standby overrides CEC_AUTO_STANDBY_MIN env var at runtime |
| **Channel Switch** | `cec_volume.py`, `autoplay.js`, `control-dashboard.html` | POST /channel/switch sets pending_channel; extension polls settings every 30s and switches; dashboard dropdown populates from bridge settings |
| **Multi-Pi Support** | `deploy/config/pi-detect.sh`, `deploy/config/xinitrc` | Auto-detects Pi model (4/5/3 B+/3/Zero 2 W/CM4), HDMI output name, ALSA card number; per-family Chromium heap/accessibility/gpu flags; same config works on any Pi |
| **Frozen-Video Detection** | `deploy/config/kiosk_watchdog.sh` | check_video_progress() polls CEC bridge /status now_playing; restarts kiosk if same video doesn't advance for VIDEO_FROZEN_THRESHOLD (5 min) |
| **PCM Card Detection** | `deploy/config/kiosk_watchdog.sh` | find_default_pcm_card() now prefers ALSA cards in RUNNING state over closed ones |
| **QR Code** | `web/index.html` (public repo ZeroXSHDW/tubehaus-pi) | QR code button next to "나" (you) in top nav bar; modal shows current page URL scannable from phone |
| **Video Auto-Play** | `tubehaus_ext/autoplay.js` | Ensures video starts playing on navigation via v.play() |
| **Keyboard Help** | `tubehaus_ext/autoplay.js` | Press ? or h to show TV remote shortcuts overlay |
| **Control Dashboard** | `deploy/config/control-dashboard.html`, `deploy/config/control-server.py` | Glass-morphism web UI on :8766; now-playing card, volume, mute, playback next/prev/play-pause, TV remote navigation, channel switcher dropdown, input switch, power off, VPN/WARP status |
| **Glass Theme** | `deploy/config/control-dashboard.html` | Frosted glass backdrop-filter, animated gradient background, translucent cards, neon D-pad |
| **Persistence** | `tubehaus_ext/autoplay.js` | localStorage (survives reboots): queue position, channel index, playback history, remote activity |
| **Channel Rotation** | `tubehaus_ext/autoplay.js` | Auto-switch channel after N videos or T minutes (CHANNEL_ROTATE_VIDEOS / CHANNEL_ROTATE_MINUTES) |
| **Number Shortcuts** | `tubehaus_ext/autoplay.js` | TV remote keys 1-9 jump to a channel; 0 cycles to next channel |
| **Now Playing OSD** | `tubehaus_ext/autoplay.js` | Volume + now-playing title overlay on screen |
| **Volume Sync** | `tubehaus_ext/autoplay.js` | Player volume changes synced back to CEC bridge (bidirectional) |
| **Pi 4 Decode** | `server/tubehaus_server.py`, `docker-compose.yml` | H.264-only (avc1), AAC audio preference — hardware decode only |
| **Network** | `server/tubehaus_server.py`, `docker-compose.yml` | IPv4-only DNS, public resolvers (1.1.1.1/8.8.8.8/9.9.9.9), DNS retry |
| **Live Streams** | `server/tubehaus_server.py` | 6 workers, 90 seg buffer, aggressive backfill, faster polling |
| **SABR Tokens** | `server/sabr/sabr.mjs` | 2-failure threshold, 6 retries format, 6 retries captions |
| **Shaka Player** | `web/y/player.js` | 180s buffer, 8 prefetch, 15 retries, codec pref AV1>VP9>H.264 |
| **Error Recovery** | `web/y/player.js`, `server/tubehaus_server.py` | 4 VOD / 6 live retries, native HLS fallback, 10s segment timeout |
| **Connections** | `server/tubehaus_server.py` | GVPool 16/host, gv_fetch 5 retries, keep-alive 60s |
| **Device Config** | `deploy/config/` | xinitrc, bash_profile, asoundrc, kiosk_watchdog.sh, tubehaus env + docker-compose examples |

---

## File Tree

```
tubehaus-cec-tweaks/
├── README.md                      # This file
├── cec_volume.py                  # CEC volume bridge (host service, :8765/volume)
├── setup-hdmi-audio.sh            # HDMI audio setup (run on boot / manually)
├── docker-compose.yml             # Docker overrides (DNS, WARP, volume mount)
├── deploy/
│   ├── tubehaus-cec-volume.service# systemd unit for the CEC bridge
│   └── config/                    # Full Pi kiosk device configuration
│       ├── xinitrc                # X11 + openbox + Chromium kiosk (DJ ICEK channel)
│       ├── bash_profile           # startx on tty1 login
│       ├── asoundrc               # ALSA default = HDMI (card 1)
│       ├── cec-auto-connect.sh    # Auto-configure CEC for any TV (udev, input switching)
│       ├── kiosk_watchdog.sh      # Monitors X11, Chromium, audio, CEC, TubeHaus
│       ├── tubehaus.env.example   # TubeHaus server environment (.env)
│       ├── tubehaus-docker-compose.example  # TubeHaus docker-compose.yml example
│       ├── control-dashboard.html # Glass-morphism web UI control dashboard
│       └── control-server.py      # Serves dashboard on :8766
├── server/
│   ├── sabr/
│   │   └── sabr.mjs               # SABR token handling, retries, captions
│   └── tubehaus_server.py         # IPv4 DNS, live pull, GVPool, H.264 filter, error recovery
├── tubehaus_ext/
│   ├── autoplay.js                # Multi-channel autoplay + CEC volume/track -> yt.settings sync
│   └── manifest.json              # Chrome extension manifest (v3)
└── web/
    └── y/
        └── player.js              # Shaka config, quality/codec pref, error recovery, CEC muted
```

---

## Detailed Changes

### 1. CEC Volume Control (`tubehaus_ext/autoplay.js`, `web/y/player.js`, `cec_volume.py`)

**Problem:** Toshiba TV remote (HDMI-CEC) volume keys worked via `cec_volume.py:8765` but didn't persist across video transitions, and the bridge only handled one channel.

**Root cause:** 
- `autoplay.js` applied CEC volume to `<video>` only, never wrote to `localStorage['yt.settings']`
- `player.js` hardcoded `v.muted = false` on init
- `player.js` only saved `settings.volume` when not muted
- `autoplay.js` was hardcoded to a single channel ID
- `cec_volume.py` only understood Toshiba-style volume keys and exited on `cec-client` failure

**Fixes:**
- `autoplay.js`: Added `syncVolumeToSettings(vol, muted)` — called on every 3s poll; `player.js:219` reads persisted mute on init; `player.js:943` persists on every `volumechange`
- `autoplay.js`: Now supports a **playlist of channels** via `CHANNEL_IDS` (array). Plays each channel's catalogue (most-viewed first) then cycles to the next channel, looping. Channel index and per-channel queue persist in `sessionStorage` across reloads.
- `cec_volume.py`: Rewritten for **universal TV remotes**:
  - `CEC_KEY_MAP` (JSON) maps any CEC operand (hex) to `volume_up`/`volume_down`/`mute_toggle`/`track_next`/`track_prev`
  - Defaults cover common codes (0x41/0x42/0x43 volume, 0x46/0x47 next/prev track)
  - `CEC_DEBUG=1` logs every received TRAFFIC line so you can read your remote's codes from the journal/log and add them to `CEC_KEY_MAP`
  - `track_next`/`track_prev` are exposed via `/volume` (cleared after each read) so any remote can skip between videos
  - `cec-client` reconnects with exponential backoff; graceful SIGTERM/SIGINT; `/health` endpoint; env overrides for port/step/volume/state/log/name

**Integration flow:**
```
Toshiba/any remote → CEC → cec_volume.py:8765 → autoplay.js poll (3s)
  → <video>.volume/.muted + localStorage['yt.settings']
  → player.js init reads settings.volume/settings.muted
  → player.js volumechange writes back to settings
  → track_next/track_prev → advance/previous video in channel playlist
```

### 1b. CEC daemon (`cec_volume.py`) + systemd service

The bridge itself (`cec_volume.py`) runs on the Pi host (not inside the TubeHaus container) and exposes `http://127.0.0.1:8765/volume` plus a `/health` endpoint. The upgraded version:

- Reconnects `cec-client` with exponential backoff if it ever exits
- Handles `SIGTERM`/`SIGINT` and cleans up
- Honours `CEC_PORT`, `CEC_STEP`, `CEC_DEFAULT_VOL`, `CEC_STATE_FILE`, `CEC_LOG_FILE`, `CEC_NAME`, `CEC_HANDLE_POWER` env overrides
- Logs to stdout and to `CEC_LOG_FILE` (default `/home/user/cec_volume.log`)

Install it as a systemd service so it survives reboots and restarts on failure:

```bash
sudo cp deploy/tubehaus-cec-volume.service /etc/systemd/system/
sudo cp cec_volume.py /home/user/cec_volume.py
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-cec-volume.service
# verify
curl http://localhost:8765/volume   # {"vol": 80, "mute": false}
curl http://localhost:8765/health   # {"ok": true, "vol": 80, "mute": false}
```

The existing `tubehaus-cec-volume.service` on this kiosk already runs it; the watchdog (`kiosk_watchdog.sh`) polls `:8765/volume` every 60s and restarts the service if it fails.

### 2. Pi 4 Hardware Decode (`server/tubehaus_server.py`, `docker-compose.yml`)

**Problem:** VP9/AV1 are software-decoded on Pi 4 (VideoCore VI), pegging CPU → under-voltage → stutter.

**Fixes:**
- `tubehaus_server.py:4035-4055`: Filter adaptive formats to **H.264 (avc1) only** for video; prefer **AAC (mp4a)** for audio, keep Opus only where no AAC exists
- `docker-compose.yml:78`: Mount local `server/tubehaus_server.py` to override image

### 3. Network Reliability (`server/tubehaus_server.py`, `docker-compose.yml`)

**Problem:** Host router DNS (192.168.x.1 via Docker 127.0.0.11) times out resolving `googlevideo.com` (12-16s stalls → frozen video).

**Fixes:**
- `tubehaus_server.py:19-33`: Monkey-patch `socket.getaddrinfo` → **IPv4-only** + 1 retry on transient failure (0.3s pause)
- `docker-compose.yml:43-46`: Container DNS → `1.1.1.1, 8.8.8.8, 9.9.9.9` (bypass router)
- `tubehaus_server.py:4941-4970`: `gv_fetch` — 5 retries, DNS error specific retry, 403/404 no-retry

### 4. Live Stream Pulling (`server/tubehaus_server.py`)

**Problem:** Live streams stalled on segment gaps, slow backfill.

**Fixes:**
- `PULL_KEEP=90` (was 60), `PULL_WORKERS=6` (was 4), `PULL_IDLE=60` (was 30)
- Backfill `last-40` (was `last-25`), pre-queue `last+1..last+3` at lower priority
- Poll interval `0.8s` (was `1.0s`), retry wait `0.2s×attempt` (was `0.3s×attempt`)
- Re-queue failed segments near edge with highest priority
- 8 fetch retries (was 5), shorter 404/500 handling

### 5. SABR Token Handling (`server/sabr/sabr.mjs`)

**Problem:** Token "turned down" (status ≠ 1) killed format immediately.

**Fixes:**
- **2-failure threshold** before aborting format (`tokenFailures >= 2`)
- Format retries: 4→6 attempts, max backoff 30s→60s, fail threshold 6→8
- Caption retries: 4→6 attempts, +200ms progressive delay
- Good token resets failure counter

### 6. Shaka Player Configuration (`web/y/player.js`)

**Buffering:**
- `bufferingGoal: 180s` (was 120s), `rebufferingGoal: 2s` (was 1s)
- `segmentPrefetchLimit: 8` (was 6), `bufferBehind: 60s` (was 30s)
- Retries: 15 (was 10), baseDelay 150ms (was 200ms), timeout 45s (was 30s)

**Manifest:**
- Retries: 8 (was 5), baseDelay 400ms (was 500ms), timeout 30s (was 20s)
- `liveSegmentsDelay: 15` (was 20), `ignoreMinBufferTime: true`

**ABR:** Disabled, `defaultBandwidthEstimate: 2e9` (was 1e9) — assume high bandwidth

**Codec preference:** AV1 (3) > VP9 (2) > H.264 (1) — applied in `pickHeight`, `dropWatch`, `rateTracks`

### 7. Error Recovery (`web/y/player.js`, `server/tubehaus_server.py`)

**Player-side:**
- VOD retries: 2→4, Live retries: 3→6
- Native HLS: 2→3 retries with quality fallback (1080p on retry)
- Clear `badCodec` on first retry to give codec another chance
- Additional error codes: 3002, 3003 treated as recoverable

**Server-side (stream proxy):**
- Segment timeout: 60s→10s (dead connection detected fast)
- Resume: 8→2 zero-byte attempts before giving up
- Resume timeout: 120s→30s
- Log itag for debugging quality selection

### 8. Connection Pooling (`server/tubehaus_server.py`)

- `GVPool`: 8→16 connections/host, timeout 20→30s, hops 3→5, 3 attempts (was 2)
- `gv_fetch`: 2→5 retries, keep-alive 50s→60s, idle 6→12/host
- Track in-use connections to prevent pool exhaustion

### 9. Docker Overrides (`docker-compose.yml`)

- `HT_WARP=0` — use host IP (avoids YouTube bot wall, no WARP rotation stalls)
- Custom DNS (1.1.1.1, 8.8.8.8, 9.9.9.9) — bypasses router DNS timeouts
- Volume mount: `./server/tubehaus_server.py:/app/server/tubehaus_server.py:ro` — local patch

---

## Installation

### On Pi 4 Kiosk (this system)

Already applied via:
1. **Docker:** `docker-compose.yml` mounts local `server/tubehaus_server.py`
2. **Web assets:** Served from `/home/user/tubehaus/web` (bind mount in docker-compose)
3. **Extension:** Chromium launched with `--load-extension=/home/user/tubehaus_ext` (AutoPlay v1.1.0)
4. **CEC daemon:** `cec_volume.py` running as `tubehaus-cec-volume.service` on :8765 (see 1b above)
5. **HDMI audio:** `setup-hdmi-audio.sh` sets the HDMI ALSA sink as default at 100%
6. **Watchdog:** `kiosk_watchdog.sh` monitors X11, Chromium, audio, CEC bridge and tubehaus; restores the session on failure

### To Apply to Clean TubeHaus Checkout

```bash
cd /path/to/tubehaus

# 1. Server patches
cp tubehaus-cec-tweaks/server/tubehaus_server.py server/
cp tubehaus-cec-tweaks/server/sabr/sabr.mjs server/sabr/

# 2. Web patches
cp tubehaus-cec-tweaks/web/y/player.js web/y/

# 3. Extension
cp tubehaus-cec-tweaks/tubehaus_ext/autoplay.js tubehaus_ext/

# 4. Docker (optional — if not using local server.py mount)
cp tubehaus-cec-tweaks/docker-compose.yml .

# 5. CEC daemon (runs on the Pi host, not in the container)
cp tubehaus-cec-tweaks/cec_volume.py /home/user/cec_volume.py
sudo cp tubehaus-cec-tweaks/deploy/tubehaus-cec-volume.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-cec-volume.service
# verify: curl http://localhost:8765/volume   -> {"vol": 80, "mute": false, "track": null}
#         curl http://localhost:8765/health   -> {"ok": true, ...}

# 6. HDMI audio (optional, run once on boot)
bash tubehaus-cec-tweaks/setup-hdmi-audio.sh

# Rebuild/restart
docker compose up -d --build

### Configuring the channel playlist
Edit `tubehaus_ext/autoplay.js` `CHANNEL_IDS` to list the channels to autoplay, in order:
```js
var CHANNEL_IDS = [
  'UCtqJjb-miZrlCYrQq4iXfgQ', // @DJICEKTV (private / default)
  'UC...',                      // second channel in the playlist
  'UC...',                      // third channel
];
```
The extension plays each channel's most-viewed videos first, then cycles to the next channel and loops. The current channel index and per-channel queue persist in `sessionStorage` across reloads.

### Configuring universal TV remotes
`cec_volume.py` maps CEC remote keys to actions. The default map covers the most common codes:
- Volume: `0x41` Volume Up, `0x42` Volume Down, `0x43` Mute
- Playback: `0x46` Next track, `0x47` Previous track, `0x44` Play/Pause
- Power: `0x36` Power Off
- Navigation (vendor-specific — map via CEC_KEY_MAP if your remote differs):
  `0x00` Select, `0x01` Up, `0x02` Down, `0x03` Left, `0x04` Right,
  `0x05` Back, `0x06` Home, `0x07` Info

Navigation actions (up/down/left/right/select/back/home/info) are dispatched
as keyboard events (Arrow keys, Enter, Escape) on the TubeHaus page so any TV
remote can navigate the TubeHaus UI.

If your remote sends different codes, set `CEC_KEY_MAP` (JSON) in the service environment, e.g.:
```ini
# /etc/default/tubehaus-cec-volume (or Environment= in the unit)
CEC_KEY_MAP={"0x08":"up","0x09":"down","0x0a":"left","0x0b":"right","0x00":"select"}
```
First, run with `CEC_DEBUG=1` and press each remote button; the journal/log (`/home/user/cec_volume.log`) prints every received TRAFFIC line and any unmapped operand. Add the observed codes to `CEC_KEY_MAP` and restart the service.

### CEC API endpoints
The bridge exposes a one-shot `action` field (cleared after each read) plus POST endpoints for external control:
- `GET  /volume`          → `{"vol": 60, "mute": false, "action": null, "power_on": true}`
- `GET  /health`          → `{"ok": true, "vol": 60, "mute": false, "action": null, "power_on": true}`
- `GET  /status`          → aggregate: vol, mute, action, power_on, now_playing, settings
- `GET  /device/list`     → `{"devices": [{"type": "TV", "name": "..."}]}`
- `GET  /now-playing`     → `{"now_playing": {"id":..., "title":..., "channel":..., "startedAt":...}}`
- `GET  /settings`        → `{"ok": true, "settings": {...}}` (channel_ids, auto_standby_minutes, etc.)
- `POST /volume/set`      → body `{"vol": 0-100, "mute": true|false}`
- `POST /track/next`      → skip to next video (204)
- `POST /track/prev`      → skip to previous video (204)
- `POST /action/next`     → skip to next video (204)
- `POST /action/prev`     → skip to previous video (204)
- `POST /action/play_pause` → toggle play/pause (204)
- `POST /action/up`       → Arrow Up navigation (204)
- `POST /action/down`     → Arrow Down navigation (204)
- `POST /action/left`     → Arrow Left navigation (204)
- `POST /action/right`    → Arrow Right navigation (204)
- `POST /action/select`   → Enter / Select (204)
- `POST /action/back`     → Escape / Back (204)
- `POST /action/home`     → Navigate to home (204)
- `POST /action/info`     → Show info OSD (204)
- `POST /power/off`       → send CEC standby to the TV (204)
- `POST /input/switch`    → send CEC Image View On to switch TV to Pi input (204)
- `POST /channel/switch`  → body `{"channel_id": "..."}` sets pending_channel for extension to switch (204)
- `POST /now-playing`     → body `{"id":..., "title":..., "channel":..., "startedAt":...}` (set by autoplay extension)
- `POST /settings`        → body `{"channel_ids": [...], "auto_standby_minutes": N, ...}` updates kiosk config (200)

### Control dashboard
A simple web UI for volume, mute, playback next/prev/play-pause, TV remote navigation (up/down/left/right/select/back/home/info), channel switcher dropdown, TV power off, input switch, now-playing display, and VPN/WARP status:
```bash
# Option A: open deploy/config/control-dashboard.html directly in a browser
# Option B: serve it on :8766
python3 deploy/config/control-server.py
# then open http://<pi-ip>:8766
```

To run the dashboard as a systemd service:
```bash
sudo cp deploy/control-dashboard.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-control-dashboard.service
```

To run the kiosk watchdog as a systemd service:
```bash
sudo cp deploy/kiosk-watchdog.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-kiosk-watchdog.service
```

The watchdog monitors X11, Chromium, audio playback, CEC bridge health, disk space, and CPU temperature — restarting anything that dies.

### Systemd services included
| Service | File | Purpose |
|---------|------|---------|
| `tubehaus-cec-volume.service` | `deploy/tubehaus-cec-volume.service` | CEC volume bridge on :8765 |
| `tubehaus-control-dashboard.service` | `deploy/control-dashboard.service` | Control dashboard on :8766 |
| `tubehaus-kiosk-watchdog.service` | `deploy/kiosk-watchdog.service` | Kiosk health watchdog |

### TV Auto-Connect (any TV provider)
Run once to auto-detect your CEC adapter, install udev rules, and configure the systemd bridge:
```bash
sudo bash deploy/config/cec-auto-connect.sh
```
What it does:
- Detects the CEC adapter (`/dev/cec`, `/dev/cec0`, USB adapters, etc.)
- Installs udev rules so the `user` can access the CEC device without sudo
- Adds a systemd override with `CEC_ADAPTER`, `CEC_NAME`, `CEC_HANDLE_POWER=1`, `CEC_DEBUG=1`
- Restarts the CEC bridge

TV features:
- **TV remote volume** — Vol+/Vol-/Mute (CEC 0x41/0x42/0x43)
- **TV remote navigation** — Up/Down/Left/Right/Select/Back/Home (dispatched as keyboard events to navigate the TubeHaus UI)
- **TV remote play/pause** — Play/Pause (CEC 0x44)
- **TV power on/off detection** — Image View On / Standby CEC messages update `power_on` in `/volume` and `/health`
- **Input switching** — When the TV powers on or a video starts, the Pi sends CEC "Image View On" so the TV auto-switches to the Pi's HDMI input
- **TV standby** — POST `/power/off` sends CEC standby to the TV

### Channel rotation
The extension can auto-switch to the next channel after a set number of videos or minutes. Edit `tubehaus_ext/autoplay.js`:
```js
var CHANNEL_ROTATE_VIDEOS = 10;   // switch channel after 10 videos (0 = disabled)
var CHANNEL_ROTATE_MINUTES = 0;   // switch channel after T minutes (0 = disabled)
```

### Number-key channel shortcuts
TV remote number keys jump to a channel in the playlist:
- `1`–`9` → jump to that channel index (1-based)
- `0` → cycle to the next channel

### Now playing OSD
Volume changes and new video starts show an on-screen display (top-center) with the volume level and current video title.

### Auto-standby
The CEC bridge can automatically put the TV into standby after N minutes of no CEC remote activity. Set `CEC_AUTO_STANDBY_MIN` in the systemd environment:
```ini
# /etc/systemd/system/tubehaus-cec-volume.service.d/override.conf
Environment="CEC_AUTO_STANDBY_MIN=30"
```
Any CEC traffic (volume, navigation, etc.) resets the idle timer.

### Keyboard shortcuts help
Press `?` or `h` on any keyboard (or map a remote key to send these) to show an overlay of all TV remote shortcuts. The overlay auto-closes after 6 seconds.

### Persistence (survives reboots)
Queue position, channel index, playback history, and volume/mute all persist in `localStorage`, so the kiosk resumes the same sequence after a reboot.

---

## Full Pi device setup (Pi 4, Pi 5, Pi 3 B+, Pi 3, Zero 2 W, CM4)

This section configures the entire kiosk device from scratch so it boots straight into TubeHaus playing the DJ ICEK channel, with CEC remote volume/track control and auto-recovery.

### Prerequisites
- Raspberry Pi 4 / Pi 5 / Pi 3 B+ / Pi 3 / Zero 2 W / CM4, HDMI-CEC TV, `cec-client` installed
- TubeHaus running (Docker) at `http://localhost/`
- Chromium installed

> **Pi 3 B+ note:** Pi 3 B+ has 1 GB RAM and a VideoCore IV GPU. `xinitrc` automatically applies `--max-old-space-size=64 --disable-gpu-compositing` when it detects a Pi 3 family model. For best results also set `MAX_HEIGHT='480'` in `user-config/preferences.env` (720p YouTube can stutter on Pi 3 B+).

### 1. Auto-start X11 on login (`~/.bash_profile`)
```bash
cp tubehaus-cec-tweaks/deploy/config/bash_profile ~/.bash_profile
```
Logs into tty1 → starts X11 → runs `~/.xinitrc`.

### 2. Kiosk session (`~/.xinitrc`)
```bash
cp tubehaus-cec-tweaks/deploy/config/xinitrc ~/.xinitrc
chmod +x ~/.xinitrc
```
Disables screen blanking, hides cursor, sets 720p output, sets HDMI PCM to 100%, launches openbox, then execs Chromium in kiosk mode on the **DJ ICEK channel** (`--app=http://localhost/channel/UCtqJjb-miZrlCYrQq4iXfgQ`) loading the AutoPlay extension from `/home/user/tubehaus_ext`.

### 3. ALSA audio → HDMI (`~/.asoundrc`)
```bash
cp tubehaus-cec-tweaks/deploy/config/asoundrc ~/.asoundrc
```
Default ALSA device = HDMI (card 1, vc4hdmi0). Run `setup-hdmi-audio.sh` on boot to set the HDMI sink as default at 100%.

### 4. CEC volume bridge (systemd)
```bash
sudo cp tubehaus-cec-tweaks/cec_volume.py /home/user/cec_volume.py
sudo cp tubehaus-cec-tweaks/deploy/tubehaus-cec-volume.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-cec-volume.service
# verify
curl http://localhost:8765/volume   # {"vol": 80, "mute": false, "track": null, "power_on": true}
curl http://localhost:8765/health   # {"ok": true, "vol": 80, "mute": false, "power_on": true}
```

### 5. Control dashboard (optional)
```bash
# Serve the dashboard on :8766 for remote control from any device on the LAN
cp tubehaus-cec-tweaks/deploy/config/control-server.py /home/user/control-server.py
cp tubehaus-cec-tweaks/deploy/config/control-dashboard.html /home/user/control-dashboard.html
python3 /home/user/control-server.py
# open http://<pi-ip>:8766
```

### 6. Kiosk watchdog (`/home/user/kiosk_watchdog.sh`)
```bash
cp tubehaus-cec-tweaks/deploy/config/kiosk_watchdog.sh /home/user/kiosk_watchdog.sh
chmod +x /home/user/kiosk_watchdog.sh
```
Monitors X11, Chromium, audio playback, CEC bridge and TubeHaus; restarts anything that dies. Started by the autologin session alongside X11.

### 6. TubeHaus server config
```bash
cp tubehaus-cec-tweaks/deploy/config/tubehaus.env.example /home/user/tubehaus/.env
cp tubehaus-cec-tweaks/deploy/config/tubehaus-docker-compose.example /home/user/tubehaus/docker-compose.yml
```
Edit `.env` for your site/ports. Key Pi 4 settings already applied: `TUBEHAUS_MAX_HEIGHT=720`, `TUBEHAUS_PREFETCH=2`, `TUBEHAUS_AUTH=none`.

### 7. Extension
```bash
cp tubehaus-cec-tweaks/tubehaus_ext/autoplay.js /home/user/tubehaus_ext/autoplay.js
cp tubehaus-cec-tweaks/tubehaus_ext/manifest.json /home/user/tubehaus_ext/manifest.json
```
Chromium is launched with `--load-extension=/home/user/tubehaus_ext`.

### Result
On boot the Pi: logs in to tty1 → starts X11/openbox → launches Chromium kiosk on the DJ ICEK channel → AutoPlay extension plays the most-viewed DJ ICEK videos, cycling channels → TV remote volume/next/prev/play-pause keys controlled via `cec_volume.py:8765` → on-screen volume/now-playing OSD → watchdog keeps everything alive → optional control dashboard on :8766 for remote management.

---

## Verification

### CEC Volume
```bash
# Test CEC bridge
curl http://localhost:8765/volume
# {"vol": 50, "mute": false}

# Use Toshiba remote Vol+/Vol-/Mute
# → OSD appears top-center
# → Next video: volume persists
# → Refresh: volume persists
# → DevTools: localStorage.getItem('yt.settings') shows volume + muted
```

### H.264 Only
```bash
# Check formats offered for a video
curl "http://localhost/api/p/eng/video/VIDEO_ID" | jq '.adaptive[] | select(.type|startswith("video/")) | .type'
# Should only show avc1 (H.264), no vp9/av01
```

### DNS
```bash
# In container
docker exec tubehaus-tubehaus-1 cat /etc/resolv.conf
# nameserver 1.1.1.1
# nameserver 8.8.8.8
# nameserver 9.9.9.9
```

### Live Stream Buffer
```bash
# Watch live pull logs
docker logs tubehaus-tubehaus-1 -f | grep "live pull"
# Should show 6 workers, segments queued ahead
```

---

## License

Matches upstream TubeHaus (MIT). This patchset is provided as-is for Pi kiosk deployments (Pi 4, Pi 5, Pi 3 B+, Pi 3, Zero 2 W, CM4).