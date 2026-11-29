FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The browser only talks to this origin; Next.js proxies /api/v1/* to the API (rewrites are fixed at build time).
ARG KS_API_ORIGIN=http://api:8000
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_PILOT_EMAIL=
ENV KS_API_ORIGIN=$KS_API_ORIGIN NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_PILOT_EMAIL=$NEXT_PUBLIC_PILOT_EMAIL NEXT_TELEMETRY_DISABLED=1
RUN npm run build
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
