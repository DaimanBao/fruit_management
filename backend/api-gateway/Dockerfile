FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY api-gateway/package*.json ./api-gateway/
RUN npm --prefix api-gateway install --no-audit --no-fund
COPY api-gateway/ ./api-gateway/
RUN npm --prefix api-gateway run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/api-gateway/package.json ./api-gateway/package.json
COPY --from=builder /app/api-gateway/node_modules ./api-gateway/node_modules
COPY --from=builder /app/api-gateway/dist ./api-gateway/dist

WORKDIR /app/api-gateway
EXPOSE 3000

CMD ["node", "dist/server.js"]
