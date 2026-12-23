FROM node:22-alpine AS build

WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY index.js ./
COPY src ./src
COPY scripts ./scripts
COPY test ./test

FROM build AS test
CMD ["node", "--import", "./scripts/env-setup.js", "--test"]

FROM build AS production-dependencies
RUN pnpm prune --prod

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/package.json /app/index.js ./
COPY --from=production-dependencies --chown=node:node /app/src ./src

USER node
EXPOSE 8080
CMD ["node", "index.js"]
