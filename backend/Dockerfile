FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci

FROM deps AS build
WORKDIR /app

COPY backend ./backend

RUN npm --workspace backend run build

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci --omit=dev

COPY --from=build /app/backend/dist ./backend/dist
COPY backend/src ./backend/src

RUN mkdir -p /app/backend/storage/card-images

WORKDIR /app/backend

EXPOSE 4000

CMD ["npm", "run", "start"]
