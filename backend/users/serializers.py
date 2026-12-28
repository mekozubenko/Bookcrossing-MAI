import re
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import User


class Registration(serializers.Serializer):
    login = serializers.RegexField(r"^[\w.@+-]+\Z", max_length=150, min_length=3)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)
    contact_type = serializers.ChoiceField(choices=User.ContactType.choices)
    contact_value = serializers.CharField(max_length=100)

    def validate(self, attrs):
        attrs["login"] = User.normalize_username(attrs["login"])
        contact = attrs["contact_value"]
        if attrs["contact_type"] == User.ContactType.TELEGRAM:
            if not re.fullmatch(r"@?[A-Za-z][A-Za-z0-9_]{4,31}", contact):
                raise serializers.ValidationError("Введите Telegram в формате @username.")
            contact = "@" + contact.lstrip("@").lower()
        else:
            contact = re.sub(r"[ ()-]", "", contact)
            if not re.fullmatch(r"\+[1-9][0-9]{8,14}", contact):
                raise serializers.ValidationError("Укажите телефон с кодом страны, начиная с +.")
        attrs["contact_value"] = contact
        validate_password(attrs["password"], User(login=attrs["login"], contact_value=contact))
        return attrs


class Credentials(serializers.Serializer):
    username = serializers.CharField(max_length=255)
    password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)


class PhoneCode(serializers.Serializer):
    verification_id = serializers.IntegerField(min_value=1, max_value=2**63-1)
    code = serializers.RegexField(r"^[0-9]{5}\Z", max_length=5, write_only=True)
