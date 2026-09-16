# ============================
# Giro Rápido — Scraper Webmotors v2
# ============================

FROM node:20-slim AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ─── Production ───
FROM node:20-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/ ./dist/
COPY input.json ./

# Diretório de dados
RUN mkdir -p /app/data

ENV NODE_ENV=production

CMD ["node", "dist/main.js"]
