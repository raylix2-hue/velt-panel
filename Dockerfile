FROM node:20-alpine

WORKDIR /app

# Native build deps for sqlite3 / bcrypt fallback if needed
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# Build Tailwind CSS v4 bundle
RUN npx @tailwindcss/cli -i ./app/public/tw.conf -o ./app/public/tailwind.css

EXPOSE 3000 8081

CMD ["sh", "-c", "if [ ! -f config.toml ]; then cp config_example.toml config.toml; fi && npm start"]
