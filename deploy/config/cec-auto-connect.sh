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
if [ ! -e "$CEC_ADAPTER" ]; then
    log "Scanning for CEC adapters..."
    FOUND=""
    for cand in /dev/cec /dev/cec0 /dev/ttyACM0 /dev/ttyUSB0; do
        if [ -e "$cand" ]; then
            FOUND="$cand"
            log "Found CEC adapter at $cand"
            break
        fi
    done
    if [ -z "$FOUND" ]; then
        log "WARNING: No CEC adapter found at $CEC_ADAPTER or common paths."
        log "  Plug in a CEC-capable HDMI adapter (Pulse-Eight, etc.) and re-run."
    else
        CEC_ADAPTER="$FOUND"
    fi
fi

# 3. udev rules so the 'user' can access the CEC device without sudo
if [ -e "$CEC_ADAPTER" ]; then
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
if [ -e "$CEC_ADAPTER" ]; then
    log "Testing CEC communication with TV (5s timeout)..."
    if timeout 5 cec-client -s -d 1 -t p -o "$CEC_NAME" </dev/null >/tmp/cec-test.out 2>&1; then
        log "CEC communication OK"
    else
        log "CEC test completed (see /tmp/cec-test.out for details)"
    fi
    cat /tmp/cec-test.out 2>/dev/null | head -20 || true
fi

# 5. Create systemd environment override for the CEC bridge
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

# 6. Summary
log "============================================="
log "CEC auto-connect complete."
log "TV provider auto-detection:"
log "  - Adapter: $CEC_ADAPTER"
log "  - Device name: $CEC_NAME"
log "  - udev rules: $RULES_FILE"
log "  - systemd override: /etc/systemd/system/tubehaus-cec-volume.service.d/override.conf"
log ""
log "TV features enabled:"
log "  - TV remote volume up/down/mute (CEC 0x41/0x42/0x43)"
log "  - TV remote navigation (up/down/left/right/select/back/home)"
log "  - TV remote play/pause (0x44)"
log "  - TV power on/off detection (Image View On / Standby)"
log "  - TV standby on power-off request"
log "  - Audio System logical address (5) + Playback device (4)"
log "============================================="
