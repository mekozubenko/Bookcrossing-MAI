"""Notificore API. Never forward provider payloads or authentication headers to the client."""
import re
import requests
from django.conf import settings

BASE = "https://one-api.notificore.ru/api"
OTP = "/2fa/authentications/otp"


class ProviderError(Exception):
    pass


def _post(path, payload, bearer=None):
    headers = {"Authorization": f"Bearer {bearer}"} if bearer else {}
    try:
        result = requests.post(BASE + path, json=payload, headers=headers,
                               timeout=(3, 8), allow_redirects=False)
        if path.endswith("/verify") and result.status_code in (400, 422):
            return {"data": {"status": "rejected"}}
        if result.status_code not in (200, 201):
            raise ProviderError()
        data = result.json()
        if not isinstance(data, dict):
            raise ProviderError()
        if path.endswith("/verify") and data.get("errors"):
            return {"data": {"status": "rejected"}}
        return data
    except (requests.RequestException, ValueError):
        raise ProviderError() from None


def authorize(key):
    token = _post("/auth/login", {"api_key": key}).get("bearer")
    if not isinstance(token, str) or not token:
        raise ProviderError()
    return token


def _otp(path, payload):
    token = authorize(settings.NOTIFICORE_API_KEY)
    data = _post(OTP + path, payload, token).get("data")
    if not isinstance(data, dict):
        raise ProviderError()
    return data


def send_otp_sms(phone):
    number = phone.lstrip("+")
    result = _otp("", {
        "channel": "SMS", "recipient": int(number),
        "sender": settings.NOTIFICORE_SENDER, "template_id": str(settings.NOTIFICORE_TEMPLATE_ID),
        "code_digits": 5, "code_max_tries": 3, "code_lifetime": 300,
    })
    identifier = str(result.get("id") or "")
    if (not re.fullmatch(r"[a-zA-Z0-9_-]{1,36}", identifier)
            or str(result.get("recipient", number)).lstrip("+") != number):
        raise ProviderError()
    return identifier


def verify_otp_sms(identifier, code):
    result = _otp(f"/{identifier}/verify", {"access_code": int(code)})
    return result.get("status") == "verified" and str(result.get("id")) == identifier
