FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/data ./data
COPY --from=build /app/scripts/seo-preflight.mjs ./scripts/seo-preflight.mjs
COPY --from=build /app/scripts/seo-backup.mjs ./scripts/seo-backup.mjs
COPY --from=build /app/scripts/seo-release-check.mjs ./scripts/seo-release-check.mjs

EXPOSE 3000

CMD ["node", "server/serve.mjs"]
