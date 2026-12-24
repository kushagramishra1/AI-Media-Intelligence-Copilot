FROM python:3.12-slim
WORKDIR /app
COPY requirements*.txt .
RUN python -m pip install --no-cache-dir -r requirements-dev.txt
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY migrations migrations
COPY alembic.ini .
COPY samples samples
ENV PYTHONUNBUFFERED=1
CMD ["python","-m","apps.worker.main"]
