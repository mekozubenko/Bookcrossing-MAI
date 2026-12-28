"""One Telegram update handler for an authenticated webhook or a single poller."""
import re
import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone


class BotError(Exception):
    pass


def call_bot(method, *, token=None, **payload):
    token = token or settings.TELEGRAM_BOT_TOKEN
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]{20,100}", token):
        raise BotError("Проверьте токен Telegram. Скопируйте его из BotFather без изменений.")
    try:
        result = requests.post(f"https://api.telegram.org/bot{token}/{method}",
                               json=payload, timeout=(5, 35), allow_redirects=False)
        if result.status_code == 409:
            raise BotError("Бот уже получает сообщения через вебхук или другую копию приложения.")
        if result.status_code in (401, 404):
            raise BotError("Telegram отклонил токен. Проверьте его в BotFather.")
        if result.status_code != 200:
            raise BotError(f"Telegram временно недоступен (HTTP {result.status_code}).")
        data = result.json()
        if data.get("ok") is not True:
            raise BotError("Telegram не подтвердил операцию.")
        return data["result"]
    except (requests.RequestException, ValueError, AttributeError, KeyError):
        raise BotError("Не удалось связаться с Telegram. Проверьте сеть и доступ к api.telegram.org.") from None


def bot_identity(token):
    me = call_bot("getMe", token=token)
    name = me.get("username") if isinstance(me, dict) else None
    if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_]{5,32}", name):
        raise BotError("Telegram не вернул имя бота.")
    return name


def process_update(update):
    from .models import User, TelegramVerification
    try:
        msg = update.get("message", {})
        sender, chat = msg.get("from", {}), msg.get("chat", {})
        uid = sender.get("id")
        name = sender.get("username")
        token = re.fullmatch(r"/start ([A-Za-z0-9_-]{43})", msg.get("text", ""))
        if (not token or type(uid) is not int or not 0 < uid < 2**63 or sender.get("is_bot")
                or chat.get("type") != "private" or chat.get("id") != uid
                or not isinstance(name, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{4,31}", name)):
            return False
    except (TypeError, AttributeError):
        return False

    challenge = TelegramVerification.verify_token(token[1])
    if not challenge or not challenge.user_id:
        return False
    with transaction.atomic():
        owner = User.objects.select_for_update().filter(pk=challenge.user_id, status="pending",
            is_active=True, contact_type="telegram", contact_value="@" + name.lower()).first()
        now = timezone.now()
        if owner and TelegramVerification.objects.filter(
                pk=challenge.pk, user=owner, status="pending", expires_at__gt=now).update(
                status="verified", verified_at=now, telegram_user_id=uid, telegram_username=name):
            owner.status = User.Status.VERIFIED
            owner.save(update_fields=["status"])
            return True
    return False
