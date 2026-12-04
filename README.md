# TubeHaus CEC Volume Control Tweaks

Minimal patchset enabling **HDMI-CEC volume control via Toshiba TV remote** on a Raspberry Pi 4 kiosk running TubeHaus.

## Problem

The `cec_volume.py` daemon (port 8765) correctly exposed TV remote volume/mute state, but:
1. `autoplay.js` only applied it to the `<video>` element — didn't persist to TubeHaus settings
2. `player.js` hardcoded `v.muted = false` on init and only saved volume when not muted
3. Volume reset on every video transition / page reload

## Solution

Three surgical changes sync CEC state → TubeHaus settings → player:

| File | Change |
|------|--------|
| `tubehaus_ext/autoplay.js` | Added `syncVolumeToSettings(vol, muted)` — writes CEC state to `localStorage['yt.settings']` on every 3s poll |
| `web/y/player.js:219` | Read `settings.muted` on player init (was `v.muted = false`) |
| `web/y/player.js:943` | Persist `settings.muted = v.muted` on every `volumechange` event |

## Integration Flow

```
Toshiba Remote (HDMI-CEC)
        ↓
cec_volume.py :8765  →  {"vol": 0-100, "mute": true/false}
        ↓
autoplay.js polls every 3s
        ↓
<video>.volume / .muted  +  localStorage['yt.settings'] ← NEW
        ↓
player.js init reads settings.volume / settings.muted  ← NEW
player.js volumechange writes back to settings          ← NEW
```

## Files in This Repo

```
tubehaus-cec-tweaks/
├── tubehaus_ext/
│   └── autoplay.js          # Chrome extension (Manifest V3) - polls CEC bridge, syncs to settings
└── web/
    └── y/
        └── player.js        # Core player - reads/writes settings.muted
```

## Installation

### 1. Prerequisites (on Pi 4 kiosk)

```bash
# CEC daemon (already running as service)
sudo apt install cec-utils
python3 /home/user/cec_volume.py &   # runs on :8765

# Chrome extension loaded via --load-extension=/home/user/tubehaus_ext
```

### 2. Apply to TubeHaus

```bash
# In your TubeHaus checkout:
cd /path/to/tubehaus

# Replace files with patched versions
cp tubehaus-cec-tweaks/tubehaus_ext/autoplay.js tubehaus_ext/
cp tubehaus-cec-tweaks/web/y/player.js web/y/

# Reload Chrome extension + refresh page
```

Or mount as volumes in docker-compose.yml:
```yaml
volumes:
  - ./tubehaus-cec-tweaks/tubehaus_ext/autoplay.js:/srv/web/tubehaus_ext/autoplay.js:ro
  - ./tubehaus-cec-tweaks/web/y/player.js:/srv/web/y/player.js:ro
```

## Verification

1. Open `http://localhost/channel/UC...` in kiosk
2. Use Toshiba remote: **Vol+ / Vol- / Mute**
3. OSD appears (top-center) showing volume %
4. Play next video → volume persists
5. Refresh page → volume persists
6. Check DevTools: `localStorage.getItem('yt.settings')` → shows `volume` + `muted`

## Upstream Reference

**Original TubeHaus:** https://github.com/biolend83/tubehaus  
**Fork with these tweaks applied:** https://github.com/ZeroXSHDW/tubehaus

This repo contains **only the CEC volume diff** — no other modifications. For full TubeHaus with additional Pi 4 optimizations (H.264-only, DNS fixes, buffer tuning, etc.), see the fork above.

## License

Matches upstream TubeHaus (MIT).