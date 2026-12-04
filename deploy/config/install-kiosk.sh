#!/bin/bash
# =====================================================================
# TubeHaus Pi 4 Kiosk Installer
# Sets up TubeHaus + CEC tweaks on a Raspberry Pi 4 TV kiosk.
#
# Run as the pi user (not root - uses sudo when needed):
#   curl -L https://raw.githubusercontent.com/ZeroXSHDW/tubehaus-pi/main/deploy/config/install-kiosk.sh | bash
# =====================================================================
set -euo pipefail

USERNAME="${USER:-pi}"
HOME_DIR="/home/$USERNAME"
REPO_DIR="$HOME_DIR/tubehaus"
CHANNEL_ID="${TUBEHAUS_CHANNEL:-UCtqJjb-miZrlCYrQq4iXfgQ}"  # DJ ICEK

log() { echo "[install-kiosk] $*"; }

# ---------------------------------------------------------------- 0. Prerequisites
log "Checking prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "ERROR: docker not installed. Install first: https://docs.docker.com/engine/install/"; exit 1; }
command -v docker compose >/dev/null 2>&1 || { echo "ERROR: docker compose not installed."; exit 1; }
command -v cec-client >/dev/null 2>&1 || { echo "WARNING: cec-client not found. Install: sudo apt-get install cec-utils"; }

# ---------------------------------------------------------------- 1. Clone repo
if [ ! -d "$REPO_DIR" ]; then
    log "Cloning TubeHaus repo to $REPO_DIR..."
    git clone https://github.com/ZeroXSHDW/tubehaus-pi.git "$REPO_DIR"
else
    log "Repo already exists at $REPO_DIR, pulling latest..."
    git -C "$REPO_DIR" pull
fi

cd "$REPO_DIR"

# ---------------------------------------------------------------- 2. Environment
if [ ! -f .env ]; then
    log "Creating .env from .env.example (Pi 4 kiosk settings)..."
    cp .env.example .env
    log "Edit .env if needed (TUBEHAUS_SITE, TUBEHAUS_NAME, etc.)"
else
    log ".env already exists, leaving as-is"
fi

# ---------------------------------------------------------------- 3. Start TubeHaus
log "Starting TubeHaus (docker compose up -d)..."
docker compose up -d

log "Waiting for TubeHaus to be ready..."
for i in $(seq 1 60); do
    if curl -s -f -o /dev/null "http://localhost/channel/$CHANNEL_ID" --max-time 5 2>/dev/null; then
        log "TubeHaus is ready"
        break
    fi
    sleep 2
done

# ---------------------------------------------------------------- 4. CEC auto-connect
log "Running CEC auto-connect (detects adapter, udev rules, systemd override)..."
sudo bash deploy/config/cec-auto-connect.sh

# ---------------------------------------------------------------- 5. Systemd services
log "Installing systemd services..."
sudo cp deploy/tubehaus-cec-volume.service /etc/systemd/system/
sudo cp deploy/control-dashboard.service /etc/systemd/system/
sudo cp deploy/kiosk-watchdog.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tubehaus-cec-volume.service
sudo systemctl enable --now tubehaus-control-dashboard.service
sudo systemctl enable --now tubehaus-kiosk-watchdog.service

# ---------------------------------------------------------------- 6. Kiosk session (X11 + Chromium)
log "Installing kiosk session config..."
cp deploy/config/xinitrc "$HOME_DIR/.xinitrc"
cp deploy/config/bash_profile "$HOME_DIR/.bash_profile"
cp deploy/config/asoundrc "$HOME_DIR/.asoundrc"
chmod +x "$HOME_DIR/.xinitrc"

# Set the channel in xinitrc
sed -i "s|UCtqJjb-miZrlCYrQq4iXfgQ|$CHANNEL_ID|g" "$HOME_DIR/.xinitrc"

# ---------------------------------------------------------------- 7. HDMI audio
log "Setting up HDMI audio..."
bash deploy/config/setup-hdmi-audio.sh

# ---------------------------------------------------------------- 8. Done
log "============================================="
log "TubeHaus Pi 4 Kiosk install complete!"
log ""
log "TubeHaus:        http://<pi-ip>:80"
log "Control dashboard: http://<pi-ip>:8766"
log "CEC bridge:      http://localhost:8765 (volume, navigation, power)"
log ""
log "Next steps:"
log "  1. Reboot to start X11 + Chromium kiosk automatically"
log "  2. Or start manually: startx"
log "  3. Edit personal preferences: ~/.config/tubehaus/preferences.env (private repo)"
log "============================================="
