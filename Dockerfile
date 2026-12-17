FROM node:26-slim AS dependencies
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++
COPY package.json package-lock.json ./
RUN npm ci

FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN npm run build
RUN mkdir -p /config && chown node:node /config

FROM node:26-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=47183 \
    HOSTNAME=0.0.0.0 \
    DISCFOLIO_CONFIG_DIR=/config
RUN mkdir -p /config /app/.next && chown node:node /config /app/.next
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/migrations ./migrations
COPY --from=build --chown=node:node /app/src/db ./src/db
COPY --from=build --chown=node:node /app/scripts/start-standalone.mjs ./scripts/start-standalone.mjs
USER node
EXPOSE 47183
CMD ["node", "scripts/start-standalone.mjs"]
