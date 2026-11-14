FROM node:24-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

RUN corepack enable && corepack prepare pnpm@10.22.0 --activate

COPY . .

RUN pnpm install --prod --frozen-lockfile --filter @coresignal/worker... \
  && rm -rf /root/.local/share/pnpm/store

WORKDIR /app/apps/worker

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:8080/healthz', (response) => process.exit(response.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["./node_modules/.bin/tsx", "src/cli/temporal-worker.ts"]
