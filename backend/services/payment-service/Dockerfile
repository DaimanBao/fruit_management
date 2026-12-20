FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/payment-service/package*.json ./services/payment-service/
RUN npm --prefix services/payment-service install --no-audit --no-fund
COPY services/payment-service/ ./services/payment-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/payment-service run db:generate
RUN npm --prefix services/payment-service run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/payment-service/package.json ./services/payment-service/package.json
COPY --from=builder /app/services/payment-service/node_modules ./services/payment-service/node_modules
COPY --from=builder /app/services/payment-service/dist ./services/payment-service/dist
COPY --from=builder /app/services/payment-service/prisma ./services/payment-service/prisma
COPY --from=builder /app/services/payment-service/src/generated ./services/payment-service/src/generated

WORKDIR /app/services/payment-service
EXPOSE 3005

CMD ["node", "dist/server.js"]
