FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY db ./db
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
