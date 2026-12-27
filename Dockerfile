FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
# JSON storage writes to ./data by default; make it writable for the
# unprivileged node user. If you mount a volume over /app/data, the
# volume itself must be writable by uid 1000.
RUN mkdir -p /app/data && chown -R node:node /app/data
ENV NODE_ENV=production
USER node
CMD ["node", "src/index.js"]
