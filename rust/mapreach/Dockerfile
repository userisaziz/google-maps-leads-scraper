# Headless lead scanner: the Rust engine, no browser, no desktop app.
#
#   docker build -f rust/mapreach/Dockerfile -t mapreach .
#   docker run --rm -v mapreach-data:/data mapreach jobs
#
# Data lives in /data (HOME is set there, so the database is /data/.mapreach/mapreach.db).

FROM rust:1-bookworm AS build
# BoringSSL (btls-sys) builds with cmake and bindgen needs libclang.
RUN apt-get update \
 && apt-get install -y --no-install-recommends cmake clang libclang-dev \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY rust/mapreach/Cargo.toml rust/mapreach/Cargo.lock ./
COPY rust/mapreach/src ./src
COPY rust/mapreach/examples ./examples
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --create-home --uid 10001 mapreach \
 && mkdir -p /data && chown mapreach:mapreach /data
COPY --from=build /src/target/release/mapreach /usr/local/bin/mapreach
ENV HOME=/data
VOLUME ["/data"]
USER mapreach
WORKDIR /data
ENTRYPOINT ["mapreach"]
CMD ["--help"]
