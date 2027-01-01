# The online demo: one container with the built website, the API and a small SQLite database.
FROM node:22-slim AS website
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN VITE_DEMO=1 npm run build

FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc pkg-config default-libmysqlclient-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=website /app/dist /app/frontend/dist
RUN useradd --create-home reader && chown -R reader /app/backend
USER reader
CMD ["sh", "start_demo.sh"]
