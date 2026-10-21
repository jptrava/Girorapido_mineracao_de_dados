# ============================================================
# apps/scraper — Node.js 20 + TypeScript (Webmotors, HTTP-based)
# Context: apps/scraper
#
# Execução única (não é daemon). Entrypoint é `node`, então o
# verificador de status roda com: ... run --rm scraper dist/checker/index.js
# ============================================================

# ── STAGE 1: Build TypeScript ───────────────────────────────
FROM node:20-slim AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ── STAGE 2: Runtime ────────────────────────────────────────
FROM node:20-slim AS runtime
WORKDIR /app

# Segurança: usuário não-root
RUN groupadd -r giro && useradd -r -g giro giro

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build --chown=giro:giro /app/dist/ ./dist/
COPY --chown=giro:giro input.json ./

RUN mkdir -p /app/data && chown giro:giro /app/data

ENV NODE_ENV=production

USER giro

ENTRYPOINT ["node"]
CMD ["dist/main.js"]
