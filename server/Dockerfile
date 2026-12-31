# Hakobune's server. From the repository's folder: docker build -t hakobune -f server/Dockerfile .
FROM rust:1-alpine AS build
RUN apk add --no-cache musl-dev gcc
WORKDIR /src
COPY core core
COPY games games
COPY ui ui
COPY src-tauri/icons/128x128.png src-tauri/icons/128x128.png
COPY server server
RUN cargo build --release --locked --manifest-path server/Cargo.toml

FROM alpine:3
LABEL org.opencontainers.image.source=https://github.com/typezangetsu/hakobune org.opencontainers.image.licenses=AGPL-3.0-or-later
RUN adduser -D -H -u 1000 hakobune && mkdir /data && chown hakobune:hakobune /data
COPY --from=build /src/server/target/release/hakobune-server /usr/local/bin/hakobune-server
COPY ui/licenses.txt /usr/share/licenses/hakobune/licenses.txt
USER hakobune
ENV HAKOBUNE_DATA=/data HAKOBUNE_ADDR=0.0.0.0:8550
VOLUME /data
EXPOSE 8550
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO /dev/null http://127.0.0.1:8550/api/v1/info || exit 1
ENTRYPOINT ["hakobune-server"]
