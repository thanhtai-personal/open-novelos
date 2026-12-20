# Build stage
FROM node:22-bookworm-slim AS build

WORKDIR /workspace/novelos/server

COPY novelos/server/package.json novelos/server/package-lock.json ./
RUN npm ci

# Keep the monorepo-relative paths used by server imports.
COPY novelos/server/ ./
COPY novelos/shared/ /workspace/novelos/shared/
COPY novelos/engine/lib/ /workspace/novelos/engine/lib/

RUN npm run build

# Keep only production dependencies in the runtime image.
RUN npm prune --omit=dev

# Runtime stage
FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PORT=3056

# Preserve the server/engine directory relationship required by relative imports.
WORKDIR /app/novelos/server

COPY --from=build --chown=node:node /workspace/novelos/server/package.json ./package.json
COPY --from=build --chown=node:node /workspace/novelos/server/node_modules ./node_modules
COPY --from=build --chown=node:node /workspace/novelos/server/dist ./dist
COPY --from=build --chown=node:node /workspace/novelos/engine/lib /app/novelos/engine/lib

USER node

EXPOSE 3056

CMD ["node", "dist/main.js"]
