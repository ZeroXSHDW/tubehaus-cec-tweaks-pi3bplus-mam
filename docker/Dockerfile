# TubeHaus server Dockerfile (arm64/amd64).
# Built by docker-compose.yml in the parent directory.
# Mounts ./server/tubehaus_server.py as a read-only patch on the Pi kiosk.
FROM python:3.13-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HT_PORT=3010 \
    HT_BIND=0.0.0.0 \
    HT_STATE=/data/state \
    HT_SABR_PORT=3033 \
    HT_SABR_DIR=/tmp/tubehaus-sabr \
    HT_SABR_DISK_MB=3000

RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends \
        ca-certificates curl ffmpeg yt-dlp \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy server code
COPY server/ /app/server/

# SABR runs under Deno (video streaming). Install Deno for amd64/arm64/armv7.
ARG DENO_VERSION=1.46.3
RUN case $(uname -m) in \
        x86_64) DENO_ARCH=x86_64-unknown-linux-gnu ;; \
        aarch64) DENO_ARCH=aarch64-unknown-linux-gnu ;; \
        armv7l|armv7) DENO_ARCH=armv7-unknown-linux-gnueabihf ;; \
        *) echo "unsupported arch $(uname -m)"; exit 1 ;; \
    esac && \
    curl -fsSL "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-${DENO_ARCH}.zip" \
        -o /tmp/deno.zip && \
    unzip -q /tmp/deno.zip -d /tmp/ && \
    mv /tmp/deno-${DENO_ARCH}/deno /usr/local/bin/deno && \
    chmod +x /usr/local/bin/deno && \
    rm -rf /tmp/deno.zip /tmp/deno-*

# Create state directory
RUN mkdir -p /data/state && chmod 777 /data/state

EXPOSE 3010 3033

# Health check matches docker-compose.yml
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:3010/api/p/health', timeout=5)"

# Start the TubeHaus server (SABR is started by the server itself)
CMD ["python3", "/app/server/tubehaus_server.py"]
