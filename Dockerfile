# Образ переносимо з ДЗ #5 (той самий Node-рантайм).
# Якщо у ДЗ #5 інша версія — поміняйте тег тут, решта не змінюється.
FROM node:22-alpine

WORKDIR /app

# Спершу маніфести — щоб шар з npm ci кешувався між збірками.
COPY package*.json ./
RUN npm ci

# Потім вихідний код і конфіги.
COPY tsconfig.json ./
COPY src ./src
COPY test ./test

# npm test сам збере проєкт (pretest -> tsc) і прожене node --test.
CMD ["npm", "test"]
