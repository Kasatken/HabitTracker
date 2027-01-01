FROM node:24-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/prisma.config.ts api/
COPY api/prisma api/prisma
COPY web/package.json web/
# Скачанное остаётся в кеше сборки: если сеть оборвётся, повтор продолжит, а не начнёт сначала.
RUN --mount=type=cache,target=/root/.npm \
  npm ci --prefer-offline --maxsockets=5 --fetch-retries=5
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production HOST=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app .
USER node
EXPOSE 3000
CMD ["npm", "start"]
