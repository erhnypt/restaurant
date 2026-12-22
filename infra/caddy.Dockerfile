FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w apps/web

# Yerel deneme (docker-compose.local.yml, `target: local`): eklentisiz resmi Caddy, TLS yok.
FROM caddy:2-alpine AS local
COPY infra/Caddyfile.local /etc/caddy/Caddyfile
COPY infra/sofra.caddy /etc/caddy/sofra.caddy
COPY --from=web /app/apps/web/dist /srv

# Üretim (varsayılan hedef). Wildcard sertifika DNS-01 ister: Cloudflare eklentili Caddy.
FROM caddy:2-builder AS caddy
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2-alpine
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY infra/sofra.caddy /etc/caddy/sofra.caddy
COPY --from=web /app/apps/web/dist /srv
