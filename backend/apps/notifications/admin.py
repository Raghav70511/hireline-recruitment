from django.contrib import admin
from common.admin import InspectionAdmin
from .models import Notification


@admin.register(Notification)
class NotificationAdmin(InspectionAdmin):
    list_display = ["title", "recipient", "kind", "read_at", "created_at"]
    search_fields = ["recipient__email", "title"]
    list_filter = ["kind", "created_at"]
