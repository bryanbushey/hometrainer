# Optional: run Hometrainer in Docker Desktop instead of installing Node.js.
# Build and run from the repo root:  docker compose -f docker/docker-compose.yml up -d
FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi \
 && npm run build \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4100 \
    DATA_DIR=/data \
    ALLOW_REMOTE_SETUP=1
COPY --from=build /app /app
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:4100/api/health || exit 1
USER node
CMD ["node", "--import", "tsx", "server/src/main.ts"]
