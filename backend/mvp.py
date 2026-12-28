"""Local launcher and explicit, separate secret-management commands. No secrets in arguments."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import warnings

BASE = Path(__file__).resolve().parent
PRIVATE = Path.home() / ".bookcrossing-mai"
LOCAL = PRIVATE / "local.json"
warnings.simplefilter("error", getpass.GetPassWarning)


def write_private(path, body, replace=False):
    path = path.expanduser().absolute()
    if path.resolve().is_relative_to(BASE.parent):
        raise SystemExit("Храните секреты за пределами проекта.")
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if replace:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as out:
            out.write(body)
            out.flush()
            os.fsync(out.fileno())
        os.replace(out.name, path)
    else:
        with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w", encoding="utf-8") as out:
            out.write(body)
            out.flush()
            os.fsync(out.fileno())


def hidden(prompt):
    try:
        return getpass.getpass(prompt)
    except getpass.GetPassWarning:
        raise SystemExit("Нет защищённого ввода. Откройте Windows Terminal или используйте winpty python mvp.py.")


def configure():
    from users.telegram import bot_identity, call_bot, BotError
    from users.sms import authorize, ProviderError
    values = {}
    print("Только локальный запуск. Скрытый ввод не показывает символов.")
    print("Enter пропускает канал. При повторной настройке пропущенный канал отключится.")
    while True:
        token = hidden("Telegram, свежий токен BotFather: ").strip()
        if not token:
            break
        try:
            name = bot_identity(token)
            if call_bot("getWebhookInfo", token=token).get("url"):
                print("У бота активен вебхук. Изменений нет. Используйте отдельного бота или см. MVP.md.")
                continue
        except BotError as error:
            print(error)
            continue
        values.update(TELEGRAM_BOT_TOKEN=token, TELEGRAM_BOT_USERNAME=name, TELEGRAM_MODE="poll")
        print(f"Telegram подтвердил имя @{name}.")
        break
    while True:
        key = hidden("Notificore, действующий API-ключ: ").strip()
        if not key:
            break
        sender = input("Одобренный отправитель SMS: ").strip()
        template = input("ID одобренного шаблона OTP: ").strip()
        if not re.fullmatch(r"[0-9]{1,9}", template) or not 3 <= len(sender) <= (15 if sender.isdigit() else 11):
            print("Проверьте отправителя и номер шаблона.")
            continue
        try:
            authorize(key)
        except ProviderError:
            print("Notificore не подтвердил доступ по HTTPS. Проверьте сеть и ключ или пропустите SMS.")
            continue
        values.update(NOTIFICORE_API_KEY=key, NOTIFICORE_SENDER=sender, NOTIFICORE_TEMPLATE_ID=template)
        print("Notificore принял API-ключ. SMS не отправлялись.")
        break
    write_private(LOCAL, json.dumps(values), replace=True)
    print(f"Локальные настройки записаны в {LOCAL}. Не публикуйте файл.")


def local_run():
    if not LOCAL.exists():
        configure()
    cfg = json.loads(LOCAL.read_text(encoding="utf-8"))
    env = {k:v for k,v in os.environ.items() if not k.startswith(("TELEGRAM_", "NOTIFICORE_"))}
    for key in ("TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME", "TELEGRAM_MODE",
                "NOTIFICORE_API_KEY", "NOTIFICORE_SENDER", "NOTIFICORE_TEMPLATE_ID"):
        if key in cfg:
            env[key] = cfg[key]
    env["DJANGO_SETTINGS_MODULE"] = "bookcrossing_mai.dev_settings"
    base = [sys.executable, "-u", "manage.py"]
    subprocess.run(base + ["migrate", "--noinput"], cwd=BASE, env=env, check=True)
    children = []
    try:
        if cfg.get("TELEGRAM_BOT_TOKEN"):
            children.append(subprocess.Popen(base + ["telegram_bot", "poll"], cwd=BASE, env=env))
        children.append(subprocess.Popen(base + ["runserver", "127.0.0.1:8000", "--noreload"], cwd=BASE, env=env))
        while True:
            for process in children:
                try:
                    code = process.wait(timeout=0.5)
                except subprocess.TimeoutExpired:
                    continue
                raise SystemExit(code or 1)
    finally:
        for process in children:
            if process.poll() is None:
                process.terminate()
            process.wait()


def server_file(path):
    # A template outside the repository. Never overwrite an existing deployment.
    text = (BASE / ".env.example").read_text(encoding="utf-8")
    for key in ("DJANGO_SECRET_KEY", "TELEGRAM_WEBHOOK_SECRET"):
        text = text.replace(key+"=\n", key+"="+secrets.token_urlsafe(64)+"\n")
    write_private(path, text)
    print(f"Новые ключи созданы в {path}. Заполните остальные параметры перед запуском.")


def rotate(path):
    import psycopg
    host = input("Хост PostgreSQL [127.0.0.1]: ").strip() or "127.0.0.1"
    port = int(input("Порт [5432]: ").strip() or "5432")
    name = input("Имя базы приложения: ").strip()
    user = input("Существующая роль приложения: ").strip()
    if not name or not user or "=" in name or "://" in name or "," in host or "/" in host:
        raise SystemExit("Нужны отдельные имя базы, имя роли и хост.")
    params = dict(host=host, port=port, dbname=name, user=user, connect_timeout=6,
                  sslmode="disable" if host in ("127.0.0.1", "::1") else "verify-full")
    previous = hidden("Текущий пароль роли PostgreSQL: ")
    if not previous:
        raise SystemExit("Нужен пароль этой роли.")
    try:
        with psycopg.connect(**params, password=previous, autocommit=True) as db:
            if not db.pgconn.used_password:
                raise SystemExit("Подключение без проверки пароля. Проверьте правила pg_hba.conf.")
            account, privileged = db.execute(
                "SELECT current_user, rolsuper FROM pg_roles WHERE rolname=current_user").fetchone()
            if privileged or account != user:
                raise SystemExit("Укажите отдельную роль приложения без прав суперпользователя.")
            print(f"Смена пароля {user} на {host}:{port}. Затронет все базы этой роли.")
            if input("Введите имя роли повторно для подтверждения: ").strip() != user:
                raise SystemExit("Отмена. Пароль не изменён.")
            password = secrets.token_urlsafe(40)
            db.execute("SET password_encryption = 'scram-sha-256'")
            write_private(path, "DB_PASSWORD="+password+"\n")
            print(f"Новый пароль подготовлен в {path}. Храните файл закрытым.")
            db.pgconn.change_password(user.encode(), password.encode())
        with psycopg.connect(**params, password=password) as check:
            if not check.pgconn.used_password or check.execute("SELECT 1").fetchone()[0] != 1:
                raise SystemExit("Нет подтверждения нового входа. Сохраните оба пароля.")
    except psycopg.Error as error:
        raise SystemExit(f"Операция не подтверждена ({type(error).__name__}). Если файл создан, сохраните его и проверьте доступ до повтора.") from None
    print("Новый вход проверен. Замените DB_PASSWORD в серверном окружении и перезапустите приложение.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", nargs="?", choices=["run", "setup", "server", "postgres"], default="run")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.command == "server":
        server_file(args.out or PRIVATE / "backend.env")
    elif args.command == "postgres":
        rotate(args.out or PRIVATE / "postgres.env")
    elif args.command == "setup":
        configure()
    else:
        local_run()


if __name__ == "__main__":
    try:
        main()
    except FileExistsError:
        sys.exit("Файл уже существует. Выберите новый путь через --out. Существующий файл сохранён.")
    except (KeyboardInterrupt, EOFError):
        sys.exit(130)
    except (ValueError, OSError, subprocess.CalledProcessError) as err:
        sys.exit(f"Проверьте параметры, доступ к файлам и зависимости ({type(err).__name__}).")
