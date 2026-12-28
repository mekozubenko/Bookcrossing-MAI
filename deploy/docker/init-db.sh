#!/bin/sh
psql -v ON_ERROR_STOP=1 --username postgres --dbname postgres <<'SQL'
\getenv app_password APP_PASSWORD
CREATE ROLE books LOGIN PASSWORD :'app_password';
CREATE DATABASE books OWNER books;
SQL
