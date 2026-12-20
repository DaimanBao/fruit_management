FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/order-service/package*.json ./services/order-service/
RUN npm --prefix services/order-service install --no-audit --no-fund
COPY services/order-service/ ./services/order-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/order-service run db:generate
RUN npm --prefix services/order-service run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/order-service/package.json ./services/order-service/package.json
COPY --from=builder /app/services/order-service/node_modules ./services/order-service/node_modules
COPY --from=builder /app/services/order-service/dist ./services/order-service/dist
COPY --from=builder /app/services/order-service/prisma ./services/order-service/prisma
COPY --from=builder /app/services/order-service/src/generated ./services/order-service/src/generated

WORKDIR /app/services/order-service
EXPOSE 3004

CMD ["node", "dist/server.js"]
