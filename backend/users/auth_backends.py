from django.contrib.auth.backends import ModelBackend


class VerifiedUserBackend(ModelBackend):
    def user_can_authenticate(self, user):
        if not super().user_can_authenticate(user):
            return False

        return user.is_superuser or user.status == user.Status.VERIFIED