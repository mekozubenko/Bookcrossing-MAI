from datetime import timedelta
import secrets
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, Client, override_settings
from django.utils import timezone
from .models import User, TelegramVerification, PhoneVerification
from .sms import ProviderError

REGISTER = "/users/api/register/"
LOGIN = "/users/api-auth/login/"
SMS = "/users/api/users/verify-phone/"
HOOK = "/users/api/telegram/webhook/"
SECRET = secrets.token_urlsafe(32)


@override_settings(TELEGRAM_MODE="webhook", TELEGRAM_WEBHOOK_SECRET=SECRET, TELEGRAM_BOT_TOKEN="test",
                   TELEGRAM_BOT_USERNAME="testbot", NOTIFICORE_API_KEY="test",
                   NOTIFICORE_TEMPLATE_ID="1", NOTIFICORE_SENDER="test",
                   PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class Accounts(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True)
        self.client.get("/users/api/session/")
        self.data = dict(login="reader", password=secrets.token_urlsafe(24),
                         contact_type="telegram", contact_value="@Reader1")

    def post(self, url, data):
        return self.client.post(url, data, content_type="application/json",
                                HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)

    def test_closed_routes(self):
        for url in ("/users/api/users/", "/users/api/users/1/", "/users/api/check/"):
            self.assertEqual(self.client.get(url).status_code, 404)

    def test_csrf(self):
        for url in (REGISTER, LOGIN, SMS):
            self.assertEqual(self.client.post(url, self.data, content_type="application/json").status_code, 403)

    def test_password(self):
        self.assertEqual(self.post(REGISTER, {**self.data, "password": "123456789012"}).status_code, 400)
        self.assertFalse(User.objects.exists())

    @override_settings(TELEGRAM_WEBHOOK_SECRET="")
    def test_no_provider(self):
        self.assertEqual(self.post(REGISTER, self.data).status_code, 503)
        self.assertFalse(User.objects.exists())

    def test_pending_login_and_telegram(self):
        info = self.post(REGISTER, self.data).json()
        url = "/users/api/telegram/verification/%s/" % info["verification_id"]
        self.assertEqual(Client().get(url).status_code, 404)
        self.assertEqual(self.client.get(url).json()["status"], "pending")
        creds = dict(username="reader", password=self.data["password"])
        self.assertEqual(self.post(LOGIN, creds).status_code, 400)
        msg = {"text": "/start " + info["bot_url"].split("=")[1],
               "from": {"id": 10, "username": "othername"}, "chat": {"id": 10, "type": "private"}}

        def webhook(secret):
            return self.client.post(HOOK, {"message": msg}, content_type="application/json",
                                    HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=secret)
        self.assertEqual(webhook("wrong").status_code, 403)
        webhook(SECRET)
        self.assertEqual(User.objects.get().status, "pending")
        msg["from"]["username"] = "Reader1"
        webhook(SECRET)
        self.assertEqual(self.client.get(url).json()["status"], "verified")
        stamp = TelegramVerification.objects.get().verified_at
        webhook(SECRET)
        self.assertEqual(TelegramVerification.objects.get().verified_at, stamp)
        self.assertEqual(self.post(LOGIN, creds).status_code, 200)
        self.assertTrue(self.client.get("/users/api/session/").json()["authenticated"])
        self.assertEqual(self.client.post("/users/api-auth/logout/", {}, content_type="application/json").status_code, 403)
        self.assertEqual(self.post("/users/api-auth/logout/", {}).status_code, 204)
        self.assertFalse(self.client.get("/users/api/session/").json()["authenticated"])

    def phone(self):
        data = {**self.data, "contact_type": "phone_number", "contact_value": "+12025550123"}
        with patch("users.views.send_otp_sms", return_value="provider-id"):
            result = self.post(REGISTER, data)
        self.assertNotIn("provider-id", result.content.decode())
        return {"verification_id": result.json()["verification_id"], "code": "12345"}

    @patch("users.views.verify_otp_sms", return_value=True)
    def test_sms_bound_to_session(self, verify):
        data = self.phone()
        other = User.objects.create_user(login="other")
        self.assertEqual(Client().post(SMS, data, content_type="application/json").status_code, 400)
        self.assertEqual(self.post(SMS, {**data, "verification_id": 9999}).status_code, 400)
        verify.assert_not_called()
        self.assertEqual(self.post(SMS, {**data, "user": other.pk}).status_code, 200)
        self.assertEqual(self.post(SMS, data).status_code, 400)
        verify.assert_called_once_with("provider-id", "12345")
        self.assertEqual(User.objects.get(login="reader").status, "verified")
        other.refresh_from_db()
        self.assertEqual(other.status, "pending")

    @patch("users.views.verify_otp_sms", return_value=False)
    def test_attempts(self, verify):
        data = self.phone()
        for _ in range(4):
            self.assertEqual(self.post(SMS, data).status_code, 400)
        self.assertEqual(verify.call_count, 3)

    @patch("users.views.verify_otp_sms", return_value=True)
    def test_expired(self, verify):
        data = self.phone()
        PhoneVerification.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.post(SMS, data).status_code, 400)
        verify.assert_not_called()

    @patch("users.views.verify_otp_sms", side_effect=ProviderError())
    def test_failed_service(self, verify):
        self.assertEqual(self.post(SMS, self.phone()).status_code, 503)
        self.assertEqual(User.objects.get().status, "pending")

    def test_rate(self):
        self.post(REGISTER, self.data)
        self.assertEqual(self.post(REGISTER, self.data).status_code, 429)

    def test_account_recovery_does_not_remove_other_users(self):
        old = User.objects.create_user(login="old", created_at=timezone.now() - timedelta(days=2))
        self.assertEqual(self.post(REGISTER, self.data).status_code, 201)
        self.assertTrue(User.objects.filter(pk=old.pk).exists())

    def test_sms_transport(self):
        from .sms import send_otp_sms
        with patch("users.sms.requests.post") as post:
            post.return_value.status_code = 200
            post.return_value.json.side_effect = [{"bearer": "test"}, {"data": {"id": "test-id"}}]
            self.assertEqual(send_otp_sms("+12025550123"), "test-id")
            for item in post.call_args_list:
                self.assertTrue(item.args[0].startswith("https://"))
                self.assertFalse(item.kwargs["allow_redirects"])

    @override_settings(TELEGRAM_MODE="poll", TELEGRAM_WEBHOOK_SECRET="", NOTIFICORE_API_KEY="")
    def test_poll_registration(self):
        from users.management.commands.telegram_bot import Command
        self.assertEqual(self.client.get("/users/api/channels/").json(), {"telegram": True, "phone_number": False})
        info = self.post(REGISTER, self.data).json()
        update = {"update_id": 45, "message": {"text": "/start " + info["bot_url"].split("=")[1],
                  "from": {"id": 13, "username": "READER1"}, "chat": {"id": 13, "type": "private"}}}
        self.assertEqual(self.client.post(HOOK, update, content_type="application/json").status_code, 403)
        with patch("users.management.commands.telegram_bot.call_bot", side_effect=[[update], KeyboardInterrupt]) as bot:
            with self.assertRaises(KeyboardInterrupt):
                Command().poll()
        self.assertEqual(bot.call_args.kwargs["offset"], 46)
        self.assertEqual(User.objects.get().status, "verified")

    @override_settings(TELEGRAM_MODE="poll", TELEGRAM_WEBHOOK_SECRET="")
    def test_poll_wrong_chat_and_expiry(self):
        from .telegram import process_update
        info = self.post(REGISTER, self.data).json()
        msg = {"text": "/start " + info["bot_url"].split("=")[1],
               "from": {"id": 13, "username": "reader1"}, "chat": {"id": 13, "type": "group"}}
        self.assertFalse(process_update({"message": msg}))
        msg["chat"]["type"] = "private"
        TelegramVerification.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertFalse(process_update({"message": msg}))
        self.assertEqual(User.objects.get().status, "pending")

    def test_sms_provider_verification(self):
        from .sms import verify_otp_sms
        with patch("users.sms.requests.post") as post:
            post.return_value.status_code = 200
            for reply, valid in (({"data": {"status": "verified", "id": "test-id"}}, True),
                                 ({"data": {"status": "verified", "id": "other"}}, False),
                                 ({"errors": [{"message": "mismatch"}]}, False)):
                post.return_value.json.side_effect = [{"bearer": "test"}, reply]
                self.assertEqual(verify_otp_sms("test-id", "12345"), valid)
                self.assertEqual(post.call_args.kwargs["json"], {"access_code": 12345})

    def test_phone_end_to_end(self):
        with patch("users.sms.requests.post") as post:
            post.return_value.status_code = 200
            post.return_value.json.side_effect = [
                {"bearer": "test"}, {"data": {"id": "job1", "recipient": "12025550123"}},
                {"bearer": "test"}, {"data": {"id": "job1", "status": "verified"}}]
            data = {**self.data, "contact_type": "phone_number", "contact_value": "+1 (202) 555-0123"}
            info = self.post(REGISTER, data).json()
            self.assertEqual(post.call_args.kwargs["json"]["recipient"], 12025550123)
            self.assertEqual(self.post(SMS, {"code": "12345", "verification_id": info["verification_id"]}).status_code, 200)
            result = self.post(LOGIN, {"username": data["login"], "password": data["password"]})
            self.assertEqual(result.status_code, 200)

    @override_settings(TELEGRAM_MODE="poll")
    def test_poll_preserves_webhook(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from io import StringIO
        with patch("users.management.commands.telegram_bot.bot_identity", return_value="testbot"), \
             patch("users.management.commands.telegram_bot.call_bot", return_value={"url": "https://example.org/"}) as bot:
            with self.assertRaises(CommandError):
                call_command("telegram_bot", "poll", stdout=StringIO())
            bot.assert_called_once_with("getWebhookInfo")
