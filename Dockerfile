FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SPACE_URL
ARG VITE_WIDGET_KEY
ARG VITE_SPACE_ID
ARG VITE_AUTOMATION_KEY
ARG VITE_MCP_URL
ARG SPECTACLES_KEY
ARG SPECTACLES_URL
RUN npm test && npm run build && npm run build:site

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html/inspect
COPY --from=build /app/public/landing.html /app/public/robots.txt /usr/share/nginx/html/
COPY --from=build /app/dist-site/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD wget -qO- http://127.0.0.1/healthz || exit 1
CMD ["nginx", "-g", "daemon off;"]
