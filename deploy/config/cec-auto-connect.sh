#!/bin/bash
# TubeHaus CEC Auto-Connect for any TV provider.
# Discovers CEC adapters, configures udev rules, sets the Pi as both an Audio
# System and Playback device, and enables TV auto-input-switching on power-on.
#
# Run once (as root or with sudo) after installing cec-utils:
#   sudo bash deploy/config/cec-auto-connect.sh
set -euo pipefail

CEC_ADAPTER="${CEC_ADAPTER:-/dev/cec}"
CEC_NAME="${CEC_NAME:-TubeHaus}"
RULES_FILE="/etc/udev/rules.d/99-tubehaus-cec.rules"

log() { echo "[cec-auto-connect] $*"; }

# 1. Ensure cec-utils is installed
if ! command -v cec-client >/dev/null 2>&1; then
    log "cec-client not found. Installing cec-utils..."
    if command -v apt-get >/dev/null 2>&1; then
        apt-get update -qq && apt-get install -y -qq cec-utils
    else
        log "ERROR: Please install cec-utils manually (apt-get install cec-utils)"
        exit 1
    fi
fi

# 2. Detect CEC adapter
ADAPTER_FOUND=""
if [ -e "$CEC_ADAPTER" ]; then
    ADAPTER_FOUND="$CEC_ADAPTER"
else
    log "Scanning for CEC adapters..."
    for cand in /dev/cec /dev/cec0 /dev/ttyACM0 /dev/ttyUSB0; do
        if [ -e "$cand" ]; then
            ADAPTER_FOUND="$cand"
            log "Found CEC adapter at $cand"
            break
        fi
    done
fi

if [ -z "$ADAPTER_FOUND" ]; then
    log "WARNING: No CEC adapter found at $CEC_ADAPTER or common paths."
    log "  Plug in a CEC-capable HDMI adapter (Pulse-Eight, etc.) and re-run."
    CEC_ADAPTER=""
else
    CEC_ADAPTER="$ADAPTER_FOUND"
fi

# 3. udev rules so the 'user' can access the CEC device without sudo
if [ -n "$CEC_ADAPTER" ]; then
    cat > "$RULES_FILE" <<EOF
# TubeHaus CEC device access for user
SUBSYSTEM=="cec", MODE="0666", GROUP="video"
SUBSYSTEM=="tty", ATTRS{idVendor}=="2572", ATTRS{idProduct}=="000[0-9]", MODE="0666", GROUP="video"
SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", ATTRS{idProduct}=="ea60", MODE="0666", GROUP="video"
EOF
    udevadm control --reload-rules 2>/dev/null || true
    udevadm trigger --subsystem-match=cec 2>/dev/null || true
    usermod -aG video "$SUDO_USER" 2>/dev/null || usermod -aG video user 2>/dev/null || true
    log "udev rules installed at $RULES_FILE"
fi

# 4. Test CEC communication with the TV
if [ -n "$CEC_ADAPTER" ]; then
    log "Testing CEC communication with TV (5s timeout)..."
    if timeout 5 cec-client -s -d 1 -t p -o "$CEC_NAME" </dev/null >/tmp/cec-test.out 2>&1; then
        log "CEC communication OK"
    else
        log "CEC test completed (see /tmp/cec-test.out for details)"
    fi
    cat /tmp/cec-test.out 2>/dev/null | head -20 || true
fi

# 5. Install logrotate config for kiosk logs
if [ -f "$(dirname "$0")/../deploy/config/logrotate.conf" ]; then
    cp "$(dirname "$0")/../deploy/config/logrotate.conf" /etc/logrotate.d/tubehaus 2>/dev/null || true
    log "logrotate config installed at /etc/logrotate.d/tubehaus"
fi

# 6. Create systemd environment override for the CEC bridge
if [ -n "$CEC_ADAPTER" ]; then
    mkdir -p /etc/systemd/system/tubehaus-cec-volume.service.d
    cat > /etc/systemd/system/tubehaus-cec-volume.service.d/override.conf <<EOF
[Service]
Environment="CEC_ADAPTER=$CEC_ADAPTER"
Environment="CEC_NAME=$CEC_NAME"
Environment="CEC_HANDLE_POWER=1"
Environment="CEC_DEBUG=1"
EOF
    systemctl daemon-reload 2>/dev/null || true
    systemctl restart tubehaus-cec-volume.service 2>/dev/null || true
    log "systemd override installed (CEC_ADAPTER=$CEC_ADAPTER, CEC_NAME=$CEC_NAME)"
fi

# 7. Summary
log "============================================="
log "CEC auto-connect complete."
log "TV provider auto-detection:"
log "  - Adapter: ${CEC_ADAPTER:-none detected}"
log "  - Device name: $CEC_NAME"
log "  - udev rules: $RULES_FILE"
log "  - systemd override: /etc/systemd/system/tubehaus-cec-volume.service.d/override.conf"
log "  - logrotate: /etc/logrotate.d/tubehaus"
log ""
log "TV features enabled:"
log "  - TV remote volume up/down/mute (CEC 0x41/0x42/0x43)"
log "  - TV remote navigation (up/down/left/right/select/back/home)"
log "  - TV remote play/pause (0x44)"
log "  - TV power on/off detection (Image View On / Standby)"
log "  - TV standby on power-off request"
log "  - Audio System logical address (5) + Playback device (4)"
log ""
log "Universal remote setup:"
log "  - Run: sudo bash deploy/config/cec-discover-keymap.sh 30"
log "  - Press every button on your remote while it runs"
log "  - Add unmapped operands to CEC_KEY_MAP in the systemd override"
log "  - Restart: sudo systemctl restart tubehaus-cec-volume"
log "============================================="
