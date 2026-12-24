FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit
COPY app app
COPY tsconfig.json next.config.mjs proxy.ts ./
ENV NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=http://api:8000
RUN npm run build
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0","-p","3000"]
