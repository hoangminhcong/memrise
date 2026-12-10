FROM node:22-bookworm-slim AS frontend
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/index.html frontend/vite.config.js ./
COPY frontend/src ./src
RUN npm run build

FROM maven:3.9-eclipse-temurin-17 AS backend
WORKDIR /src/backend
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=frontend /src/frontend/dist /src/frontend/dist
RUN mvn -B package

FROM eclipse-temurin:17-jre-noble
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv \
    && rm -rf /var/lib/apt/lists/*
COPY audio/requirements.txt audio/speak.py ./audio/
RUN python3 -m venv /opt/tts \
    && /opt/tts/bin/pip install --no-cache-dir -r audio/requirements.txt
COPY --from=backend /src/backend/target/vuontu-1.0.0.jar ./app.jar

ENV BIND_ADDRESS=0.0.0.0 \
    TTS_PYTHON=/opt/tts/bin/python \
    TTS_SCRIPT=/app/audio/speak.py \
    TTS_CACHE=/tmp/vuontu-audio
CMD ["sh", "-c", "exec java -jar app.jar --server.port=${PORT:-10000}"]
