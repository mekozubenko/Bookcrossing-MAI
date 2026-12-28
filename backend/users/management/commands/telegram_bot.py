import time
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections
from users.telegram import call_bot, process_update, bot_identity, BotError


class Command(BaseCommand):
    help = "Получение сообщений Telegram без публичного сервера или настройка HTTPS-вебхука."

    def add_arguments(self, parser):
        parser.add_argument("mode", choices=["poll", "webhook", "status", "disconnect"], default="status", nargs="?")

    def handle(self, *args, **options):
        mode = options["mode"]
        try:
            name = bot_identity(settings.TELEGRAM_BOT_TOKEN)
            if name.casefold() != settings.TELEGRAM_BOT_USERNAME.casefold():
                raise BotError("Имя бота не совпадает с TELEGRAM_BOT_USERNAME.")
            installed = call_bot("getWebhookInfo").get("url", "")
            self.stdout.write(f"@{name}. Вебхук " + ("включён." if installed else "выключен."))
            if mode == "status":
                return
            if mode == "disconnect":
                if call_bot("deleteWebhook", drop_pending_updates=False) is not True:
                    raise BotError("Не удалось отключить вебхук.")
                self.stdout.write("Вебхук отключён. Ожидающие сообщения сохранены.")
                return
            if mode == "webhook":
                from users.views import telegram_ready
                if settings.DEBUG or settings.TELEGRAM_MODE != "webhook" or not telegram_ready():
                    raise BotError("Проверьте серверный режим, имя бота и секрет вебхука.")
                url = f"https://{settings.ALLOWED_HOSTS[0]}/users/api/telegram/webhook/"
                if installed and installed != url:
                    raise BotError("Сейчас настроен другой адрес. Сначала согласуйте переключение.")
                call_bot("setWebhook", url=url, secret_token=settings.TELEGRAM_WEBHOOK_SECRET,
                         allowed_updates=["message"], drop_pending_updates=False)
                if call_bot("getWebhookInfo").get("url") != url:
                    raise BotError("Адрес вебхука не подтверждён.")
                self.stdout.write("Telegram подтвердил адрес вебхука.")
                return
            if installed:
                raise BotError("У бота есть активный вебхук. Он не изменён. См. инструкцию.")
            if settings.TELEGRAM_MODE != "poll":
                raise BotError("Для получения сообщений установите TELEGRAM_MODE=poll.")
            self.stdout.write("Бот получает сообщения. Оставьте процесс запущенным.", ending="\n")
            self.poll()
        except BotError as error:
            raise CommandError(str(error)) from None
        except KeyboardInterrupt:
            return

    def poll(self):
        offset = 0
        retries = 0
        while True:
            try:
                updates = call_bot("getUpdates", offset=offset, timeout=20, allowed_updates=["message"])
                retries = 0
            except BotError:
                retries += 1
                if retries >= 4:
                    raise
                time.sleep(2**retries)
                continue
            for update in updates:
                close_old_connections()
                process_update(update)
                offset = update["update_id"] + 1
