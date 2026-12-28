from urllib.parse import urlsplit
from django.conf import settings
from rest_framework import serializers
from .models import Listing


def safe_cover(url):
    if not url:
        return None
    try:
        parts = urlsplit(url)
        if (parts.scheme == "https" and parts.hostname in settings.COVER_HOSTS
                and parts.port in (None, 443) and parts.username is None
                and "\\" not in url and parts.netloc.lower() in {parts.hostname, f"{parts.hostname}:443"}):
            return url
    except ValueError:
        pass
    return None


class PublicListing(serializers.ModelSerializer):
    photo_url = serializers.SerializerMethodField()

    def get_photo_url(self, listing) -> str | None:
        return safe_cover(listing.photo_url)

    class Meta:
        model = Listing
        fields = ("id", "title", "genre", "author", "summary", "photo_url", "location", "created_at")


class MyListing(PublicListing):
    class Meta(PublicListing.Meta):
        fields = PublicListing.Meta.fields + ("contact_value", "contact_type", "status")


class WriteListing(serializers.ModelSerializer):
    consent = serializers.BooleanField(write_only=True, required=False)
    summary = serializers.CharField(min_length=20, max_length=4000)
    author = serializers.CharField(max_length=200)
    location = serializers.CharField(max_length=200)

    class Meta:
        model = Listing
        fields = ("id", "title", "genre", "author", "summary", "photo_url", "location", "consent")

    def validate_photo_url(self, value):
        if value and not safe_cover(value):
            raise serializers.ValidationError("Используйте разрешённый HTTPS-адрес или оставьте поле пустым.")
        return value or None

    def validate(self, attrs):
        if set(self.initial_data) - (set(self.fields) - {"id"}):
            raise serializers.ValidationError("Переданы недоступные поля.")
        consent = attrs.pop("consent", False)
        if self.instance is None and (not consent or self.initial_data.get("consent") is not True):
            raise serializers.ValidationError({"consent": "Подтвердите публикацию контакта."})
        return attrs
