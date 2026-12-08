FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite inlines these at build time.
ARG VITE_API_URL
ARG VITE_CLERK_PUBLISHABLE_KEY
ENV VITE_API_URL=$VITE_API_URL VITE_CLERK_PUBLISHABLE_KEY=$VITE_CLERK_PUBLISHABLE_KEY
RUN npm run build

FROM nginx:1.27-alpine
# Content Security Policy origins (see nginx.conf.template). Override at run time:
#   CSP_CLERK_ORIGIN  your Clerk Frontend API, e.g. https://clerk.example.com in production
#   CSP_API_ORIGIN    the API origin when it isn't proxied under /api, e.g. https://api.example.com
ENV CSP_CLERK_ORIGIN="https://*.clerk.accounts.dev" \
    CSP_API_ORIGIN=""
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
