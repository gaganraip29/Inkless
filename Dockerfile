# Mera Hisaab - static PWA. Multi-stage: build with Node, serve with nginx (~75 MB nginx-alpine image, ready in well under a second).
#   docker build -t mera-hisaab .            && docker run --rm -p 8080:8080 mera-hisaab
#   docker build -f Dockerfile.test -t mh-test .   (runs the unit tests, incl. the 30-sentence test set)
# No API keys or env vars are needed at build or run time (keyless mode, FR-15).

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --loglevel=error

FROM deps AS build
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=2s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["nginx", "-g", "daemon off;"]
