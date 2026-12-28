# Буккроссинг МАИ в Docker

Для одного Linux-сервера с Docker Engine и Docker Compose v2 либо для WSL с интеграцией Docker Desktop. Нужны sh, OpenSSL, curl и доступ к образам, PyPI и npm. Все команды выполняйте из корня проекта. На машине сборки не нужны Python и Node.js.

## Первый запуск в WSL

```sh
docker compose version
docker info
sh deploy/docker/setup.sh
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
sh deploy/docker/smoke.sh
```

Откройте https://localhost:8443. Сертификат для localhost самоподписанный на 14 дней, браузер может показать предупреждение. Скрипт проверки доверяет только локальному сертификату. Он проверяет HTML, ответ API каналов регистрации и состояние миграций. Если браузер не принимает сертификат, проверьте сайт скриптом. Для публичного сайта нужен доверенный сертификат.

Скрипт setup.sh запускают один раз. Он создаёт корневой .env с разными случайными паролями и ключом Django. Он не меняет существующий .env. Не путайте его с backend/.env. Не публикуйте .env, сертификаты, резервные копии или вывод docker compose config с подставленными значениями.

## Передача на сервер

Передайте коммит с этими файлами. Локальный .env на сервер не копируйте. На чистом сервере направьте DNS на сервер, выделите TCP 443 под контейнер Nginx и получите доверенный сертификат. Замените books.example.org своим доменом.

```sh
sh deploy/docker/setup.sh books.example.org
mkdir -p -m 700 .tls
install -m 644 /path/to/fullchain.pem .tls/fullchain.pem
install -m 600 /path/to/privkey.pem .tls/privkey.pem
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
sh deploy/docker/smoke.sh
```

Скопируйте реальные файлы сертификата и ключа, без символьных ссылок на недоступные контейнеру каталоги. Автопродление настраивается на хосте. После замены файлов выполните docker compose exec web nginx -t и docker compose exec web nginx -s reload. Порт 80 не используется. Если на хосте уже стоит HTTPS-прокси, заранее согласуйте порт и схему проксирования. Конфигурация рассчитана на прямой HTTPS до контейнера web.

## Регистрация и внешние сервисы

По умолчанию Telegram и SMS отключены. Для регистрации нужен хотя бы один рабочий канал. В корневом .env заполните TELEGRAM_BOT_USERNAME без @ и TELEGRAM_BOT_TOKEN либо NOTIFICORE_API_KEY, NOTIFICORE_SENDER и NOTIFICORE_TEMPLATE_ID. Секрет вебхука уже создан. Примените изменения командой docker compose up -d --wait. Для Telegram на публичном домене выполните:

```sh
docker compose exec backend python manage.py telegram_bot webhook
docker compose exec backend python manage.py telegram_bot status
```

Отдельно проверьте регистрацию, подтверждение контакта, вход и публикацию объявления. Smoke-тест не отправляет SMS и не вызывает Telegram. Внешние обложки по умолчанию отключены.

## Как это работает

- web собирает React через npm ci, lint и Vite. Nginx отдаёт SPA и проксирует /users/ и /listings/ в Gunicorn на том же домене. Админка и Swagger закрыты. Публичная статика Django в этой конфигурации не используется.
- backend запускает проверку Django и миграции перед Gunicorn. Используется один экземпляр backend. Для него нужен исходящий доступ к провайдерам.
- db создаёт пустую базу PostgreSQL 17 и отдельную роль books при первом запуске. Импорт старой SQLite не выполняется. Данные живут в томе pgdata.
- cache хранит временные данные Redis. PostgreSQL и Redis отключены от сети и доступны приложению через два общих тома с Unix-сокетами. Требования TLS для удалённых сервисов сохранены.

## Обновление и диагностика

```sh
docker compose ps
docker compose logs --tail=80 db cache backend web
docker compose exec -T backend python manage.py check --deploy
```

Сохраните .env в защищённом хранилище. Перед обновлением сделайте резервную копию за пределами репозитория и проверьте её. Пример для Bash:

```bash
umask 077
backup="$HOME/books-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T db sh -c 'PGPASSWORD="$APP_PASSWORD" pg_dump -U books -d books -Fc' > "$backup" &&
docker compose exec -T db pg_restore --list < "$backup" > /dev/null
```

После получения нового кода снова выполните сборку с --wait и smoke.sh. При изменении зависимостей используйте проверенные в проекте requirements.txt и package-lock.json. При ошибке сборки сохраните первое сообщение об ошибке. Для остановки используйте docker compose down. Флаг -v удаляет том с базой. Смена паролей в .env сама по себе не меняет пароли уже созданных ролей PostgreSQL.
