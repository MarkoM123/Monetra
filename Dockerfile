FROM nginxinc/nginx-unprivileged:stable-alpine
COPY monetra.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/
EXPOSE 8080
