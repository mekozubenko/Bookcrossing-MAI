from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from django.db.models import F
from users.models import User
from .models import Listing
from .serializers import MyListing, PublicListing, WriteListing


class ListingViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    throttle_scope = "write"

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_throttles(self):
        if self.action == "get_contact":
            self.throttle_scope = "contact"
        elif self.request.method in ("GET", "HEAD"):
            self.throttle_scope = "catalog"
        return super().get_throttles()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Listing.objects.none()
        rows = Listing.objects.order_by("-created_at", "-pk")
        if self.action in ("list", "retrieve", "get_contact"):
            return rows.filter(status=Listing.Status.ACTIVE, user__is_active=True,
                               user__status=User.Status.VERIFIED,
                               contact_type=F("user__contact_type"), contact_value=F("user__contact_value"))
        return rows.filter(user=self.request.user)

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return PublicListing
        if self.action == "get_my_listings":
            return MyListing
        return WriteListing

    def perform_create(self, serializer):
        user = self.request.user
        if user.status != User.Status.VERIFIED or not user.contact_value:
            raise PermissionDenied("Сначала подтвердите контакт.")
        serializer.save(user=user, status=Listing.Status.ACTIVE,
                        contact_type=user.contact_type, contact_value=user.contact_value)

    @action(detail=False, methods=["get"])
    def get_my_listings(self, request):
        return Response(self.get_serializer(self.get_queryset(), many=True).data)

    @action(detail=True, methods=["get"], url_path="contact")
    def get_contact(self, request, pk=None):
        row = self.get_object()
        return Response({"listing_id": row.pk, "contact_type": row.contact_type,
                         "contact_value": row.contact_value})
