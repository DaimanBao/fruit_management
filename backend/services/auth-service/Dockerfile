FROM node:20-slim AS builder

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY shared/package*.json ./shared/
RUN npm --prefix shared install --no-audit --no-fund
COPY shared/ ./shared/
RUN npm --prefix shared run build

COPY services/auth-service/package*.json ./services/auth-service/
RUN npm --prefix services/auth-service install --no-audit --no-fund
COPY services/auth-service/ ./services/auth-service/
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npm --prefix services/auth-service run db:generate
RUN npm --prefix services/auth-service run build

FROM node:20-slim AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/node_modules ./shared/node_modules

COPY --from=builder /app/services/auth-service/package.json ./services/auth-service/package.json
COPY --from=builder /app/services/auth-service/node_modules ./services/auth-service/node_modules
COPY --from=builder /app/services/auth-service/dist ./services/auth-service/dist
COPY --from=builder /app/services/auth-service/prisma ./services/auth-service/prisma
COPY --from=builder /app/services/auth-service/src/generated ./services/auth-service/src/generated

WORKDIR /app/services/auth-service
EXPOSE 3001

CMD ["node", "dist/server.js"]
