# Base stage for building the static files
FROM node:22-bookworm-slim AS base
WORKDIR /app

COPY package.json pnpm-lock.yaml ./

# Enable Corepack and activate the exact pnpm version declared in package.json
RUN corepack enable && corepack prepare --activate
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm run build

# Runtime stage for serving the application
FROM nginx:mainline-alpine-slim AS runtime
COPY --from=base /app/dist /usr/share/nginx/html
EXPOSE 80
