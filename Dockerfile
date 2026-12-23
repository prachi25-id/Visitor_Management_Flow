# ============================================
# Identiqa Visitor Management System - Production Dockerfile
# ============================================

# Build stage
FROM node:20-alpine AS builder

RUN apk add --no-cache bash

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml .npmrc ./

RUN pnpm install --frozen-lockfile

# Cache bust: change this value to force recompile
ARG CACHE_BUST=1
COPY . .

RUN pnpm run build

# Runner stage
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV HOSTNAME="0.0.0.0"
ENV TZ=UTC

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/drizzle.config.ts ./
COPY --from=builder --chown=nextjs:nodejs /app/src/storage/database/shared/schema.ts ./src/storage/database/shared/schema.ts

USER nextjs

EXPOSE 4000

CMD ["node", "server.js"]
