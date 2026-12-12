# Use Node.js 22 LTS (Alpine) for a lightweight, modern runtime image
FROM node:22-alpine AS base

# poppler-utils (pdftotext/pdftoppm) untuk ekstraksi & render PDF pada AI scoring
RUN apk add --no-cache poppler-utils

# Install pnpm globally via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

# -----------------------------------------------------------------------------
# 1. Dependencies Stage
# -----------------------------------------------------------------------------
FROM base AS deps
WORKDIR /app

# Copy package manager lockfiles and package.json files
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma/

# Install dependencies (including devDependencies needed for build, like prisma generate)
RUN pnpm install --frozen-lockfile

# -----------------------------------------------------------------------------
# 2. Build Stage
# -----------------------------------------------------------------------------
FROM base AS builder
WORKDIR /app

# Copy installed dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma

# Copy source code and config files
COPY . .

# Generate Prisma client and build NestJS app
RUN pnpm prisma:generate
RUN pnpm build

# -----------------------------------------------------------------------------
# 3. Production / Development Runner Stage
# -----------------------------------------------------------------------------
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=development
ENV PORT=3001

# Copy production node_modules, generated prisma client, and compiled build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json
# Needed by `prisma migrate deploy` (reads the datasource URL from here).
COPY --from=builder /app/prisma7.config.ts ./prisma7.config.ts

EXPOSE 3001

CMD ["pnpm", "start:prod"]
