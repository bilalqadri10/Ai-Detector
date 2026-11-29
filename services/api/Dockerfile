# Build context: repository root
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace services/api --omit=dev --no-audit --no-fund
COPY services/api/src services/api/src
WORKDIR /app/services/api
ENV NODE_ENV=production
RUN mkdir -p /keys && chown node:node /keys
USER node
EXPOSE 4000
CMD ["node", "src/index.js"]
