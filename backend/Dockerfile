FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_SETTINGS_MODULE=bookcrossing_mai.settings
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && pip check
COPY . .
USER 10001:10001
ENTRYPOINT ["/bin/sh", "/app/start.sh"]
CMD ["gunicorn","bookcrossing_mai.wsgi:application","--bind=0.0.0.0:8000","--workers=2","--threads=4","--timeout=45"]
