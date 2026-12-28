from django.urls import path
from . import views

urlpatterns = [
    path("api/channels/", views.Channels.as_view(), name="channels"),
    path("api/session/", views.Session.as_view(), name="session"),
    path("api-auth/login/", views.SignIn.as_view(), name="login"),
    path("api-auth/logout/", views.SignOut.as_view(), name="logout"),
    path("api/register/", views.RegisterView.as_view(), name="register"),
    path("api/telegram/webhook/", views.telegram_webhook, name="tg_webhook"),
    path("api/telegram/verification/<int:verification_id>/", views.TelegramStatus.as_view(), name="tg_status"),
    path("api/users/verify-phone/", views.PhoneCheck.as_view(), name="verify_phone"),
]
