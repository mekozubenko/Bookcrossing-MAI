from django.conf import settings
from django.urls import include, path

urlpatterns = [
    path("listings/", include("listings.urls")),
    path("users/", include("users.urls")),
]
if settings.DEBUG:
    from django.contrib import admin
    from drf_spectacular.views import SpectacularSwaggerView, SpectacularAPIView
    from rest_framework.permissions import AllowAny

    urlpatterns += [
        path("admin/", admin.site.urls),
        path("api/schema/", SpectacularAPIView.as_view(permission_classes=[AllowAny]), name="schema"),
        path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema", permission_classes=[AllowAny]), name="docs"),
    ]
