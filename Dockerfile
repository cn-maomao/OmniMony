# syntax=docker/dockerfile:1.7
# Multi-stage multi-arch Dockerfile for OmniMony Web Studio & Control Plane (linux/amd64, linux/arm64)

FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json ./
COPY server/package.json ./server/
COPY web/package.json ./web/
COPY desktop/package.json ./desktop/

# Install only server and web workspaces (skip electron binary download in container build)
RUN npm install --workspace=@omnimony/server --workspace=@omnimony/web --no-audit --no-fund

COPY server ./server
COPY web ./web

RUN npm --workspace=@omnimony/server run build && npm --workspace=@omnimony/web run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ARG INSTALL_QEMU=0
ENV NODE_ENV=production \
    OMNIMONY_DOCKER=1 \
    OMNIMONY_HOST=0.0.0.0 \
    OMNIMONY_PORT=8787 \
    OMNIMONY_DATA_DIR=/data \
    OMNIMONY_WEB_DIST=/app/web/dist

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      openssh-client \
      android-tools-adb \
    && if [ "$INSTALL_QEMU" = "1" ]; then \
         apt-get install -y --no-install-recommends qemu-system-arm qemu-system-x86 qemu-utils; \
       fi \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data /firmware

COPY package.json ./
COPY server/package.json ./server/
RUN npm install --workspace=@omnimony/server --omit=dev --no-audit --no-fund

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/web/dist ./web/dist
COPY runtime/linux ./runtime/linux

EXPOSE 8787

VOLUME ["/data", "/firmware"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8787/api/health || exit 1

CMD ["node", "server/dist/index.js"]
