from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from users.models import User
from .models import Listing

BASE = "/listings/api/"


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class Listings(TestCase):
    def setUp(self):
        cache.clear()
        self.owner, self.reader = [
            User.objects.create_user(login=name, status="verified", contact_type="telegram", contact_value="@"+name)
            for name in ("owner1", "reader2")
        ]
        self.data = dict(title="Книга", author="Автор", summary="Описание нашей тестовой книги",
                         location="МАИ", genre="science")
        self.book = Listing.objects.create(user=self.owner, status="active", contact_type="telegram",
                                           contact_value="@owner1", **self.data)
        self.path = BASE + str(self.book.pk) + "/"

    def test_public_data(self):
        for path in (BASE, self.path):
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            for field in ("contact_value", "contact_type", "user", "consent_at", "@owner1"):
                self.assertNotIn(field, response.content.decode())
        self.assertEqual(self.client.get(self.path + "contact/").status_code, 403)
        self.assertEqual(self.client.get(BASE + "get_my_listings/").status_code, 403)
        self.assertEqual(self.client.post(BASE, self.data).status_code, 403)
        self.assertEqual(self.client.delete(self.path).status_code, 403)

    def test_contact_and_owner(self):
        self.client.force_login(self.reader)
        contact = self.client.get(self.path + "contact/")
        self.assertIn("no-store", contact["Cache-Control"])
        self.assertEqual(contact.json()["contact_value"], self.owner.contact_value)
        self.assertEqual(self.client.get(BASE + "get_my_listings/").json(), [])
        self.assertEqual(self.client.delete(self.path).status_code, 404)
        self.assertEqual(self.client.patch(self.path, {"title":"X"}, content_type="application/json").status_code, 404)
        self.assertTrue(Listing.objects.filter(pk=self.book.pk, title="Книга").exists())

    def test_status(self):
        self.client.force_login(self.reader)
        for state in ("hidden", "archived", "given", "pending"):
            Listing.objects.update(status=state)
            self.assertEqual(self.client.get(BASE).json(), [])
            self.assertEqual(self.client.get(self.path).status_code, 404)
            self.assertEqual(self.client.get(self.path + "contact/").status_code, 404)

    def test_owner_write(self):
        self.client.force_login(self.owner)
        post = lambda **extra: self.client.post(BASE, {**self.data, **extra}, content_type="application/json")
        self.assertEqual(post().status_code, 400)
        self.assertEqual(post(consent=True, user=self.reader.pk).status_code, 400)
        self.assertEqual(post(consent=True, contact_value="@other").status_code, 400)
        self.assertEqual(post(consent=True, status="active").status_code, 400)
        new = post(consent=True)
        self.assertEqual(new.status_code, 201)
        row = Listing.objects.get(pk=new.json()["id"])
        self.assertEqual(row.contact_value, self.owner.contact_value)
        self.assertEqual(row.user, self.owner)
        self.assertEqual(row.status, "active")
        self.assertEqual(self.client.patch(self.path, {"title":"Новое"}, content_type="application/json").status_code, 200)
        self.assertEqual(self.client.delete(self.path).status_code, 204)
        self.assertEqual(Listing.objects.get().pk, row.pk)

    @override_settings(COVER_HOSTS={"images.example.org"})
    def test_overrides(self):
        self.client.force_login(self.owner)
        for data in ({"photo_url":"http://images.example.org/a.jpg"},
                     {"photo_url":"https://external.example.org/a.jpg"}, {"user":self.reader.pk},
                     {"status":"active"}, {"created_at":"2020-01-01"}, {"contact_value":"new"}):
            self.assertEqual(self.client.patch(self.path, data, content_type="application/json").status_code, 400)
        self.assertEqual(self.client.patch(self.path, {"photo_url":"https://images.example.org/a.jpg"},
                                           content_type="application/json").status_code, 200)

    def test_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.owner)
        self.assertEqual(client.delete(self.path).status_code, 403)
        client.get("/users/api/session/")
        self.assertEqual(client.delete(self.path, HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value).status_code, 204)

    def test_contact_changed(self):
        self.client.force_login(self.reader)
        self.owner.contact_value = "@changed"
        self.owner.save(update_fields=["contact_value"])
        self.assertEqual(self.client.get(self.path + "contact/").status_code, 404)
        self.assertEqual(self.client.get(BASE).json(), [])

    def test_contact_limit(self):
        self.client.force_login(self.reader)
        for _ in range(20):
            self.assertEqual(self.client.get(self.path + "contact/").status_code, 200)
        self.assertEqual(self.client.get(self.path + "contact/").status_code, 429)
