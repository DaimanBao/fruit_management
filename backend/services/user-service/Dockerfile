FROM node:20-alpine AS builder

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/user-service/package*.json ./services/user-service/
RUN npm --prefix services/user-service install --no-audit --no-fund
COPY services/user-service/ ./services/user-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/user-service run db:generate
RUN npm --prefix services/user-service run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/user-service/package.json ./services/user-service/package.json
COPY --from=builder /app/services/user-service/node_modules ./services/user-service/node_modules
COPY --from=builder /app/services/user-service/dist ./services/user-service/dist
COPY --from=builder /app/services/user-service/prisma ./services/user-service/prisma
COPY --from=builder /app/services/user-service/src/generated ./services/user-service/src/generated

WORKDIR /app/services/user-service
EXPOSE 3002

CMD ["node", "dist/server.js"]
