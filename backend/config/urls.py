from django.contrib import admin
from django.urls import path, include
from common.health import health

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/", include("portal.urls")),
]
