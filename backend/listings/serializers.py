from rest_framework import serializers
from .models import Listing

class ListingSerializer(serializers.ModelSerializer):

    class Meta:
        read_only_fields = ("user",)
        model = Listing
        fields = ['id', 'user', 'title', 'genre', 'author', 'summary', 'photo_url', 'location', 'contact_value', 'contact_type', 'consent_at', 'created_at']