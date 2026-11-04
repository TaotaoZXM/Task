FROM node:22-bookworm-slim
WORKDIR /opt/c02-fitness-helper
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=3920
ENV DATA_DIR=/var/lib/c02-fitness-helper
EXPOSE 3920
CMD ["npx", "tsx", "server/src/index.ts"]
