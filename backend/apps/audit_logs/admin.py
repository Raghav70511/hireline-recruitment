from django.contrib import admin
from common.admin import InspectionAdmin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(InspectionAdmin):
    list_display = [
        "action",
        "actor",
        "target_type",
        "target_id",
        "source",
        "created_at",
    ]
    search_fields = ["action", "actor__email"]
    list_filter = ["target_type", "source"]
