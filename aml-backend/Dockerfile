# syntax=docker/dockerfile:1

FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --include=dev --legacy-peer-deps
COPY . .
RUN ./node_modules/.bin/nest build
# Prune devDependencies in-place so we can copy clean node_modules to production
RUN npm prune --omit=dev --legacy-peer-deps

FROM node:20-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
EXPOSE 3000
CMD ["node", "dist/main.js"]
