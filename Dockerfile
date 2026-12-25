FROM nginx:1.27-alpine

# Remove default nginx config and install Cloud Run static config (port 8080)
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy standalone static web studio
COPY web/ /usr/share/nginx/html/

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
