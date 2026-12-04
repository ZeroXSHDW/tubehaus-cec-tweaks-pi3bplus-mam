#!/bin/bash
# HDMI Audio Setup Script - run on boot or manually

echo "=== HDMI Audio Setup ==="

# Wait for pipewire to start
sleep 3

# List audio devices
echo "Available sinks:"
pactl list short sinks

# Find HDMI sink
HDMI_SINK=$(pactl list short sinks | grep -i hdmi | head -1 | cut -f1)
if [ -n "$HDMI_SINK" ]; then
    echo "Found HDMI sink: $HDMI_SINK"
    pactl set-default-sink "$HDMI_SINK"
    pactl set-sink-volume "$HDMI_SINK" 100%
    pactl set-sink-mute "$HDMI_SINK" 0
    echo "Set HDMI as default sink at 100% volume"
else
    echo "No HDMI sink found, trying fallback..."
    # Try common HDMI sink names
    for sink in $(pactl list short sinks | cut -f2); do
        if echo "$sink" | grep -qi "hdmi\|bcm2835"; then
            echo "Trying: $sink"
            pactl set-default-sink "$sink"
            pactl set-sink-volume "$sink" 100%
            pactl set-sink-mute "$sink" 0
            break
        fi
    done
fi

# Verify
echo "Default sink:"
pactl info | grep "Default Sink"

# Test audio
speaker-test -t sine -f 440 -l 1 -s 1 2>/dev/null || true

echo "=== HDMI Audio Setup Complete ==="
