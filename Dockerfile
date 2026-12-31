# Start from a small Linux that already has Node 24
FROM node:24-slim

# Work in /app inside the image (created if missing)
WORKDIR /app

# Only the package files first, so the install below can be cached
COPY package.json package-lock.json ./

# Install exactly what the lockfile says (clean install)
RUN npm ci

# Now the rest of the code
COPY . .

# Production build, saved into the image
RUN npm run build

# Documentation only: the app listens on 3000
EXPOSE 3000

# Runs when a container starts, not during the build
CMD ["npm", "start"]

