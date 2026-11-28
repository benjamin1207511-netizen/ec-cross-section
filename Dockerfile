FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server ./server
COPY public ./public

ENV NODE_ENV=production
ENV PORT=8787
ENV BASE_PATH=/

EXPOSE 8787

CMD ["node", "server/index.js"]
