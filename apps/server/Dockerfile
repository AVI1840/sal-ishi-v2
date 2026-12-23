# בונים מהשורש: docker build -f apps/server/Dockerfile .
FROM node:22-slim AS build
WORKDIR /src
COPY . .
RUN npm ci --ignore-scripts && npm run build:field-server

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production WEB_DIR=/app/web
RUN npm init -y >/dev/null && npm install --omit=dev --ignore-scripts pg@8.13.1
COPY --from=build /src/dist/server/server.mjs ./server.mjs
COPY --from=build /src/dist/sal-app ./web
USER node
EXPOSE 8080
HEALTHCHECK CMD node -e "fetch('http://localhost:8080/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.mjs"]
