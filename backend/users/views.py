from drf_spectacular.utils import extend_schema
import json
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib import auth
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import F
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt, csrf_protect
from django.views.decorators.http import require_POST
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import User, TelegramVerification, PhoneVerification
from .serializers import Credentials, Registration, PhoneCode
from .telegram import process_update
from .sms import send_otp_sms, verify_otp_sms, ProviderError


def digest(namespace, value):
    return salted_hmac(namespace, value, algorithm="sha256").hexdigest()


def limit(namespace, value, maximum, window):
    key = "rate:" + digest(namespace, value)
    if cache.add(key, 1, timeout=window):
        return
    try:
        count = cache.incr(key)
    except ValueError:
        # The key expired between operations.
        if cache.add(key, 1, timeout=window):
            return
        raise Throttled() from None
    if count > maximum:
        raise Throttled(detail="Слишком много попыток. Попробуйте позже.")


@method_decorator(csrf_protect, name="dispatch")
class PublicAPI(APIView):
    # DRF SessionAuthentication normally checks CSRF only after authentication.
    permission_classes = [AllowAny]


class Session(PublicAPI):
    throttle_scope = "session"

    @extend_schema(responses=dict)
    def get(self, request):
        get_token(request)
        if not request.user.is_authenticated:
            return Response({"authenticated": False})
        user = request.user
        return Response({"authenticated": True, "login": user.login,
                         "contact_type": user.contact_type, "contact_value": user.contact_value})


class SignIn(PublicAPI):
    throttle_scope = "login"

    @extend_schema(request=Credentials, responses=dict)
    def post(self, request):
        data = Credentials(data=request.data)
        data.is_valid(raise_exception=True)
        login = User.normalize_username(data.validated_data["username"])
        limit("login", login.casefold(), 15, 300)
        user = auth.authenticate(request._request, username=login, password=data.validated_data["password"])
        if not user:
            return Response({"detail": "Проверьте логин, пароль и подтверждение контакта."}, status=400)
        request.session.flush()
        auth.login(request._request, user)
        return Response({"authenticated": True})


class SignOut(APIView):
    throttle_scope = "session"

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        auth.logout(request._request)
        return Response(status=204)


def telegram_ready():
    return (settings.TELEGRAM_BOT_TOKEN
            and re.fullmatch(r"[a-zA-Z0-9_]{5,32}", settings.TELEGRAM_BOT_USERNAME)
            and (settings.TELEGRAM_MODE == "poll" or (settings.TELEGRAM_MODE == "webhook"
                 and re.fullmatch(r"[a-zA-Z0-9_\-]{32,256}", settings.TELEGRAM_WEBHOOK_SECRET))))


def phone_ready():
    return (settings.NOTIFICORE_API_KEY and settings.NOTIFICORE_SENDER
            and re.fullmatch(r"[0-9]{1,9}", settings.NOTIFICORE_TEMPLATE_ID))


def pending_account(data):
    # A retry can only resume the same unverified account with the original credentials.
    failure = "Невозможно продолжить регистрацию. Проверьте данные или войдите."
    existing = User.objects.filter(login=data["login"]).first()
    if existing:
        if (existing.status == User.Status.PENDING and existing.is_active and not existing.is_staff
                and not existing.is_superuser and existing.contact_value == data["contact_value"]
                and existing.contact_type == data["contact_type"] and existing.check_password(data["password"])):
            return existing
        raise ValidationError(failure)
    try:
        with transaction.atomic():
            return User.objects.create_user(**data)
    except IntegrityError:
        raise ValidationError(failure) from None


class Channels(PublicAPI):
    throttle_scope = "session"

    @extend_schema(responses=dict)
    def get(self, request):
        return Response({"telegram": bool(telegram_ready()), "phone_number": bool(phone_ready())})


class RegisterView(PublicAPI):
    throttle_scope = "register"

    @extend_schema(request=Registration, responses={201: dict})
    def post(self, request):
        if request.user.is_authenticated:
            return Response({"detail": "Сначала выйдите из аккаунта."}, status=403)
        data = Registration(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        phone = values["contact_type"] == User.ContactType.PHONE_NUMBER
        if not (phone_ready() if phone else telegram_ready()):
            return Response({"detail": "Этот способ подтверждения пока недоступен."}, status=503)
        contact = values["contact_value"]
        limit("contact-minute", contact, 1, 60)
        limit("contact-day", contact, 5, 86400)
        user = pending_account(values)
        request.session.cycle_key()
        if phone:
            limit("sms-total", "service", 100, 86400)
            try:
                provider_id = send_otp_sms(contact)
            except ProviderError:
                return Response({"detail": "SMS не отправлено. Повторите регистрацию позже с теми же данными."}, status=503)
            with transaction.atomic():
                User.objects.select_for_update().get(pk=user.pk)
                PhoneVerification.objects.filter(user=user, is_verified=False).update(expires_at=timezone.now())
                challenge = PhoneVerification.objects.create(
                    user=user, code_hash=digest("sms", provider_id + ":" + contact),
                    expires_at=timezone.now() + timedelta(minutes=5))
            request.session["sms"] = [challenge.pk, user.pk, provider_id]
            return Response({"verification_type": "phone", "verification_id": challenge.pk}, status=201)
        with transaction.atomic():
            User.objects.select_for_update().get(pk=user.pk)
            TelegramVerification.objects.filter(user=user, status="pending").update(expires_at=timezone.now())
            raw, challenge = TelegramVerification.create_token(user)
        request.session["tg"] = challenge.pk
        return Response({"verification_type": "telegram", "verification_id": challenge.pk,
                         "bot_url": f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}?start={raw}"}, status=201)


class PhoneCheck(PublicAPI):
    throttle_scope = "phone"

    @extend_schema(request=PhoneCode, responses=dict)
    def post(self, request):
        form = PhoneCode(data=request.data)
        form.is_valid(raise_exception=True)
        challenge = request.session.get("sms")
        invalid = Response({"verified": False, "detail": "Код неверен, истёк или исчерпан лимит попыток."}, status=400)
        if not phone_ready() or not challenge or challenge[0] != form.validated_data["verification_id"]:
            return invalid
        pk, uid, provider_id = challenge
        user = User.objects.filter(pk=uid, status="pending", is_active=True, contact_type="phone_number").first()
        if not user:
            return invalid
        rows = PhoneVerification.objects.filter(
            pk=pk, user=user, is_verified=False,
            code_hash=digest("sms", provider_id + ":" + user.contact_value))
        if not rows.filter(attempts__lt=3, expires_at__gt=timezone.now()).update(attempts=F("attempts") + 1):
            return invalid
        try:
            if not verify_otp_sms(provider_id, form.validated_data["code"]):
                return invalid
        except ProviderError:
            return Response({"detail": "Не удалось проверить код. Попробуйте позже."}, status=503)
        with transaction.atomic():
            owner = User.objects.select_for_update().filter(pk=uid, is_active=True, status="pending",
                        contact_type="phone_number", contact_value=user.contact_value).first()
            if not owner or not rows.filter(expires_at__gt=timezone.now()).update(is_verified=True):
                return invalid
            owner.status = User.Status.VERIFIED
            owner.save(update_fields=["status"])
        del request.session["sms"]
        return Response({"verified": True})


class TelegramStatus(PublicAPI):
    throttle_scope = "status"

    @extend_schema(responses=dict)
    def get(self, request, verification_id):
        if request.session.get("tg") != verification_id:
            return Response(status=404)
        item = TelegramVerification.objects.filter(pk=verification_id).first()
        if not item:
            return Response(status=404)
        if item.status == "pending" and item.expires_at <= timezone.now():
            return Response({"status": "expired"}, status=410)
        return Response({"status": item.status})


@csrf_exempt
@require_POST
def telegram_webhook(request):
    # Telegram is not a browser. Authenticate its server before decoding the body.
    header = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    if settings.TELEGRAM_MODE != "webhook" or not telegram_ready() or not secrets.compare_digest(header.encode(), settings.TELEGRAM_WEBHOOK_SECRET.encode()):
        return JsonResponse({"ok": False}, status=403)
    if request.content_type != "application/json":
        return JsonResponse({"ok": False}, status=415)
    try:
        update = json.loads(request.body)
    except (ValueError, RecursionError):
        return JsonResponse({"ok": False}, status=400)
    process_update(update)
    return JsonResponse({"ok": True})
