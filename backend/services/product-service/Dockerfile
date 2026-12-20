FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/product-service/package*.json ./services/product-service/
RUN npm --prefix services/product-service install --no-audit --no-fund
COPY services/product-service/ ./services/product-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/product-service run db:generate
RUN npm --prefix services/product-service run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/product-service/package.json ./services/product-service/package.json
COPY --from=builder /app/services/product-service/node_modules ./services/product-service/node_modules
COPY --from=builder /app/services/product-service/dist ./services/product-service/dist
COPY --from=builder /app/services/product-service/prisma ./services/product-service/prisma
COPY --from=builder /app/services/product-service/src/generated ./services/product-service/src/generated

WORKDIR /app/services/product-service
EXPOSE 3003

CMD ["node", "dist/server.js"]
