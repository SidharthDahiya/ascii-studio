# Stage 1: Build clean static dist/ bundle
FROM python:3.12-alpine AS builder

WORKDIR /app
COPY scripts/ ./scripts/
COPY web/ ./web/
RUN python3 scripts/build_static_site.py

# Stage 2: Serve static assets via lean Nginx Alpine (~25 MB)
FROM nginx:1.27-alpine

RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist/ /usr/share/nginx/html/

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
