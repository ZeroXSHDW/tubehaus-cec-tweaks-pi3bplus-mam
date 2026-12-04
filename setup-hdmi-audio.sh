#!/bin/bash
# HDMI Audio Setup Script - run on boot or manually.
# This system uses ALSA directly (no PulseAudio/PipeWire), so configure via amixer + ~/.asoundrc.
# Uses dynamic ALSA card detection so it works on any Pi model (Pi 4, Pi 5, Zero 2 W, CM4).

echo "=== HDMI Audio Setup (ALSA) ==="

# List ALSA cards/devices
echo "ALSA cards:"
aplay -l 2>/dev/null || true

# Find the default ALSA PCM card dynamically (prefer RUNNING state, fall back to any card, then card 1)
# Checks ALL PCM playback subdevices across ALL cards, not just pcm0p/sub0.
find_default_pcm_card() {
    local card state best=""
    for card in /proc/asound/card*/pcm*/sub*/status; do
        [ -f "$card" ] || continue
        state=$(grep -o "^state: [A-Z]*" "$card" 2>/dev/null)
        if [ "$state" = "state: RUNNING" ]; then
            echo "$card"
            return 0
        fi
        if [ -z "$best" ]; then best="$card"; fi
    done
    [ -n "$best" ] && echo "$best" || echo "/proc/asound/card1/pcm0p/sub0/status"
}

PCM_STATUS=$(find_default_pcm_card)
ALSA_CARD="${PCM_STATUS#/proc/asound/card}"
ALSA_CARD="${ALSA_CARD%%/*}"

echo "Detected ALSA PCM card: $ALSA_CARD ($PCM_STATUS)"

# Set HDMI PCM to 100% unmute on detected card
amixer -c "$ALSA_CARD" sset 'PCM' 100% unmute 2>/dev/null || true
echo "HDMI PCM set to 100% unmute (ALSA card $ALSA_CARD)"

# Ensure ~/.asoundrc points to detected HDMI card
if [ ! -f ~/.asoundrc ]; then
    cat > ~/.asoundrc <<EOF
pcm.!default {
    type plug
    slave.pcm "hw:$ALSA_CARD,0"
}

ctl.!default {
    type hw
    card $ALSA_CARD
}
EOF
    echo "Created ~/.asoundrc -> HDMI (card $ALSA_CARD)"
else
    # Update existing ~/.asoundrc to use detected card if it hardcodes card 1
    if grep -q "hw:1,0" ~/.asoundrc 2>/dev/null || grep -q "card 1" ~/.asoundrc 2>/dev/null; then
        cat > ~/.asoundrc <<EOF
pcm.!default {
    type plug
    slave.pcm "hw:$ALSA_CARD,0"
}

ctl.!default {
    type hw
    card $ALSA_CARD
}
EOF
        echo "Updated ~/.asoundrc -> HDMI (card $ALSA_CARD)"
    else
        echo "~/.asoundrc already present (kept)"
    fi
fi

# Verify default PCM
echo "Default PCM status:"
cat "$PCM_STATUS" 2>/dev/null | grep -i state || true

echo "=== HDMI Audio Setup Complete ==="
