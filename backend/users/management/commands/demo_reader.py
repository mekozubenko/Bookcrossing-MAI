import secrets
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from users.models import User


class Command(BaseCommand):
    help = "Создать нового тестового читателя только в локальной SQLite."

    def add_arguments(self, parser):
        parser.add_argument("login", nargs="?", default="qa_reader")

    def handle(self, *args, **options):
        if (not settings.DEBUG or settings.SETTINGS_MODULE != "bookcrossing_mai.dev_settings"
                or settings.DATABASES["default"]["ENGINE"] != "django.db.backends.sqlite3"):
            raise CommandError("Доступно только в локальной конфигурации dev_settings.")
        login = options["login"]
        if User.objects.filter(login=login).exists():
            raise CommandError("Логин занят. Укажите другой логин после demo_reader.")
        password = secrets.token_urlsafe(18)
        User.objects.create_user(login=login, password=password, status=User.Status.VERIFIED,
                                 contact_type=User.ContactType.TELEGRAM, contact_value="@local_demo")
        self.stdout.write(f"Локальный логин {login}\nРазовый вывод пароля {password}\nНе публикуйте эти данные.")
