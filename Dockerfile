# Debian rather than Alpine: the ONNX runtime needs glibc.
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY knowledge ./knowledge
# Download the embedding model at build time, so the container works offline.
RUN node -e "import('./dist/rag/embeddings.js').then((m) => new m.LocalEmbeddings().embedQuery('warm up'))"
USER node
# MCP over stdio: run with `docker run -i`.
CMD ["node", "dist/index.js"]
