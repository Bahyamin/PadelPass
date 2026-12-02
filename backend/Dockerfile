# Image of the API (SDD 3.3: Docker container on Render).
FROM node:22-slim

# Prisma applies the migrations with a native engine, which needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencies first: this layer is rebuilt only when they change. The install
# runs "prisma generate", which needs the schema.
COPY package.json package-lock.json prisma.config.js ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Production: the login cookie is only sent over HTTPS.
ENV NODE_ENV=production
USER node

# At each deployment: the migrations, the starting data (new database only),
# then the server. If one step fails, the server does not start and Render
# keeps the previous version online.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node prisma/seed.js --if-empty && exec node src/server.js"]
