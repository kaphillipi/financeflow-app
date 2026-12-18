# Imagem única: a API (Node) entrega também o site (build web do Expo).
FROM node:22-slim

WORKDIR /srv

# Dependências primeiro, para aproveitar o cache entre deploys
COPY api/package.json api/package-lock.json ./api/
COPY app/package.json app/package-lock.json ./app/
RUN npm ci --prefix api && npm ci --prefix app

COPY . .

# Build do site; a API do site publicado é a mesma origem (/api)
RUN npm run build:web --prefix app

ENV NODE_ENV=production
ENV WEB_DIR=/srv/app/dist
EXPOSE 3333
CMD ["npm", "start", "--prefix", "api"]
