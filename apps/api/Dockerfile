FROM ghcr.io/astral-sh/uv:0.12.13 AS uvtool
FROM python:3.13-slim
COPY --from=uvtool /uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never PYTHONUNBUFFERED=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project && useradd --uid 10001 --create-home cortex
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./
USER 10001
EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--proxy-headers", "--forwarded-allow-ips", "172.29.253.2"]
