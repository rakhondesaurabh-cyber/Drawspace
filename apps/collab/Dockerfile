FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/collab/package.json ./apps/collab/package.json

RUN npm ci --include=dev

COPY packages/shared ./packages/shared
COPY apps/collab ./apps/collab

RUN npm --workspace=@drawspace/shared run build && npm --workspace=@drawspace/collab run build

EXPOSE 1234 1235
CMD ["node", "apps/collab/dist/index.js"]
