# syntax=docker/dockerfile:1.7
#
# Nexora API image.
# - Multi-stage: the JDK and Maven never reach the runtime image.
# - Multi-arch: the build stage runs on the builder's own platform (the jar is architecture-neutral),
#   so `docker buildx build --platform linux/amd64,linux/arm64` needs no emulation for Maven.
# - Runs as an unprivileged user (uid 10001) and works with a read-only root filesystem
#   (mount a tmpfs at /tmp and a volume at /data/uploads).
# Base images are pinned by digest; Dependabot keeps the pins current.

ARG JDK_IMAGE=eclipse-temurin:21-jdk-noble@sha256:43151467884a80872f6b3683c08969a8d07188ce3d0c357da52bb7e931c350c1
ARG JRE_IMAGE=eclipse-temurin:21-jre-noble@sha256:d8c4be3c3bfbb003cf84ce7ad32dd73533cee8f21bd8a0a1f9a38eaddcdfd443

# ---------------------------------------------------------------------------- build
FROM --platform=$BUILDPLATFORM ${JDK_IMAGE} AS build
WORKDIR /workspace

# Resolve dependencies first so source-only changes reuse this layer.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q dependency:go-offline

COPY src/ src/
# Tests run in CI (they need Docker for Testcontainers); the image build only packages.
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q package -DskipTests \
 && cp target/nexora-backend-*.jar application.jar \
 && java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# ---------------------------------------------------------------------------- runtime
FROM ${JRE_IMAGE} AS runtime

LABEL org.opencontainers.image.title="nexora-backend" \
      org.opencontainers.image.description="Nexora e-commerce REST API (Spring Boot)" \
      org.opencontainers.image.licenses="MIT"

RUN groupadd --system --gid 10001 nexora \
 && useradd --system --uid 10001 --gid nexora --home-dir /app --no-create-home --shell /usr/sbin/nologin nexora \
 && mkdir -p /app /data/uploads \
 && chown nexora:nexora /data/uploads

WORKDIR /app
# Layer order: rarely-changing dependencies first, application classes last.
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/spring-boot-loader/ ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./

ENV SPRING_PROFILES_ACTIVE=prod \
    PORT=8080 \
    UPLOAD_DIR=/data/uploads \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -Djava.io.tmpdir=/tmp"

USER 10001:10001
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=120s --retries=4 \
  CMD curl -fsS http://127.0.0.1:8080/actuator/health/readiness > /dev/null || exit 1

ENTRYPOINT ["java", "-jar", "application.jar"]
