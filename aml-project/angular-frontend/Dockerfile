# syntax=docker/dockerfile:1
# Build context must be the monorepo root (.) so we can COPY aml-project + this folder.

# Debian-based image: glibc + esbuild behave more reliably on Docker Desktop (Windows)
# than Alpine when building Angular. Host node_modules must NOT be copied in — see repo-root .dockerignore.
FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY aml-project/package.json ./
RUN npm install --include=dev --legacy-peer-deps
COPY aml-project/ .
RUN ./node_modules/.bin/ng build --configuration=production
RUN BROWSER_DIR="$(find dist -type d -name browser | head -n 1)" && \
    test -n "$BROWSER_DIR" || (echo "No dist/.../browser folder found after build" && exit 1) && \
    mkdir -p /out && cp -a "$BROWSER_DIR"/. /out/

FROM httpd:2.4-alpine

RUN sed -i 's/^#\(LoadModule rewrite_module\)/\1/' /usr/local/apache2/conf/httpd.conf

RUN sed -i '/<Directory "\/usr\/local\/apache2\/htdocs">/,/<\/Directory>/s/AllowOverride None/AllowOverride All/' \
    /usr/local/apache2/conf/httpd.conf

COPY aml-project/angular-frontend/spa-httpd.conf /usr/local/apache2/conf/extra/spa-httpd.conf
RUN grep -q 'Include conf/extra/spa-httpd.conf' /usr/local/apache2/conf/httpd.conf || \
    echo 'Include conf/extra/spa-httpd.conf' >> /usr/local/apache2/conf/httpd.conf

COPY --from=build /out/ /usr/local/apache2/htdocs/

EXPOSE 80
