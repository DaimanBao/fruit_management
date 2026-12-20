FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/promotion-service/package*.json ./services/promotion-service/
RUN npm --prefix services/promotion-service install --no-audit --no-fund
COPY services/promotion-service/ ./services/promotion-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/promotion-service run db:generate
RUN npm --prefix services/promotion-service run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/promotion-service/package.json ./services/promotion-service/package.json
COPY --from=builder /app/services/promotion-service/node_modules ./services/promotion-service/node_modules
COPY --from=builder /app/services/promotion-service/dist ./services/promotion-service/dist
COPY --from=builder /app/services/promotion-service/prisma ./services/promotion-service/prisma
COPY --from=builder /app/services/promotion-service/src/generated ./services/promotion-service/src/generated

WORKDIR /app/services/promotion-service
EXPOSE 3006

CMD ["node", "dist/server.js"]
