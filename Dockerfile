# syntax=docker/dockerfile:1

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: better-sqlite3 sudah dibundel prebuild (tak perlu node-gyp/Python)
RUN npm ci --ignore-scripts --no-audit --no-fund \
    && node -e "require('better-sqlite3'); console.log('sqlite prebuild OK')"

FROM node:22-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3700 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Jakarta
# tzdata agar zona waktu host/container juga ikut WIB
RUN apt-get update \
    && apt-get install -y --no-install-recommends tzdata \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
RUN rm -rf ./data ./uploads ./.env
EXPOSE 3700
CMD ["node", "server.js"]
