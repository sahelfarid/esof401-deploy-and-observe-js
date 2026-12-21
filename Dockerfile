# Use the lightweight official Node.js 20 Alpine base image
FROM node:20-alpine AS runtime

# Set production environment defaults
ENV NODE_ENV=production \
    PORT=8000 \
    HOST=0.0.0.0 \
    SERVICE_NAME=esof401-js-api \
    LOG_LEVEL=INFO

WORKDIR /usr/src/app

# Copy package manifests first to maximize Docker layer caching
COPY package*.json ./

# Install production dependencies only (uses npm ci when package-lock.json exists)
RUN if [ -f package-lock.json ]; then \
      npm ci --omit=dev --no-audit --no-fund; \
    else \
      npm install --omit=dev --no-audit --no-fund; \
    fi && npm cache clean --force

# Copy application source code with non-root ownership
COPY --chown=node:node app/ ./app/

# Create shared log directory writable by the non-root "node" user (UID 1000)
RUN mkdir -p /var/log/app && chown -R node:node /var/log/app

# Drop root privileges for container security
USER node

EXPOSE 8000

# Container healthcheck using Node's built-in fetch (no curl required in Alpine)
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "app/server.js"]
