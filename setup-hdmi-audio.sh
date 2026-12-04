#!/bin/bash
# HDMI Audio Setup Script - run on boot or manually.
# This system uses ALSA directly (no PulseAudio/PipeWire), so configure via amixer + ~/.asoundrc.

echo "=== HDMI Audio Setup (ALSA) ==="

# List ALSA cards/devices
echo "ALSA cards:"
aplay -l 2>/dev/null || true

# Default ALSA device is HDMI (card 1, vc4hdmi0) via ~/.asoundrc.
# vc4hdmi exposes no hardware mixer, so amixer is a no-op there but harmless.
amixer -c 1 sset 'PCM' 100% unmute 2>/dev/null || true
echo "HDMI PCM set to 100% unmute (ALSA card 1)"

# Ensure ~/.asoundrc points to HDMI
if [ ! -f ~/.asoundrc ]; then
    cat > ~/.asoundrc <<'EOF'
pcm.!default {
    type plug
    slave.pcm "hw:1,0"
}

ctl.!default {
    type hw
    card 1
}
EOF
    echo "Created ~/.asoundrc -> HDMI (card 1)"
else
    echo "~/.asoundrc already present"
fi

# Verify default PCM
echo "Default PCM status:"
cat /proc/asound/card1/pcm0p/sub0/status 2>/dev/null | grep -i state || true

echo "=== HDMI Audio Setup Complete ==="
