# ============================================================
# apps/frontend — React 19 + Vite (Node.js 20) → Nginx
# Context: apps/frontend
#
# Stages:
#   deps    — node_modules; usado pelo compose de dev (Vite dev server)
#   build   — build de produção (/app/dist)
#   runtime — Nginx servindo o build (compose de prod)
# ============================================================

FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime

# SPA fallback + proxy para o backend
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
