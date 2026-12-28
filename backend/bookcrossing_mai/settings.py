"""Production only. Serve behind one trusted HTTPS proxy on the same origin."""
import os
import re
from urllib.parse import urlsplit
from django.core.exceptions import ImproperlyConfigured
from .common import *


def required(key):
    value = os.getenv(key, "")
    if not value.strip():
        raise ImproperlyConfigured(f"Set {key} in the server environment.")
    return value


SECRET_KEY = required("DJANGO_SECRET_KEY")
if len(SECRET_KEY) < 50 or len(set(SECRET_KEY)) < 12 or SECRET_KEY.startswith("django-insecure-"):
    raise ImproperlyConfigured("Generate a fresh DJANGO_SECRET_KEY with secrets.token_urlsafe(64).")

ALLOWED_HOSTS = [s.strip() for s in required("DJANGO_ALLOWED_HOSTS").split(",")]
if any(not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9.-]*", h) for h in ALLOWED_HOSTS):
    raise ImproperlyConfigured("List explicit DNS names only.")
DATABASES = {"default": {
    "ENGINE": "django.db.backends.postgresql",
    "NAME": required("DB_NAME"), "USER": required("DB_USER"),
    "PASSWORD": required("DB_PASSWORD"), "HOST": required("DB_HOST"),
    "PORT": os.getenv("DB_PORT", "5432"),
    "OPTIONS": {"sslmode": os.getenv("DB_SSLMODE", "verify-full"), "connect_timeout": 5},
}}
if DATABASES["default"]["OPTIONS"]["sslmode"] != "verify-full" and required("DB_HOST") not in {"127.0.0.1", "localhost", "::1", "/var/run/postgresql"}:
    raise ImproperlyConfigured("Use verify-full for remote PostgreSQL.")
CACHES = {"default": {
    "BACKEND": "django.core.cache.backends.redis.RedisCache",
    "LOCATION": required("REDIS_URL"),
    "OPTIONS": {"socket_timeout": 3, "socket_connect_timeout": 3},
    "KEY_PREFIX": "bookcrossing",
}}
_redis = urlsplit(required("REDIS_URL"))
_local_socket = CACHES["default"]["LOCATION"] == "unix:///run/cache/redis.sock?db=0"
_local_tcp = _redis.scheme == "redis" and _redis.hostname in {"localhost", "127.0.0.1", "::1"}
if not (_local_socket or _local_tcp or (_redis.scheme == "rediss" and _redis.hostname)):
    raise ImproperlyConfigured("Use a private Redis instance and TLS for remote connections.")

# Nginx overwrites BOTH headers, Gunicorn is reachable only from the trusted proxy.
REST_FRAMEWORK = {**REST_FRAMEWORK, "NUM_PROXIES": 1}
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 86400
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
SESSION_COOKIE_NAME = "__Host-sessionid"
CSRF_COOKIE_NAME = "__Host-csrftoken"
