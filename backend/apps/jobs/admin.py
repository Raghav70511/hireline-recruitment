from django.contrib import admin
from common.admin import InspectionAdmin
from .models import Job


@admin.register(Job)
class JobAdmin(InspectionAdmin):
    list_display = [
        "title",
        "department",
        "location",
        "status",
        "openings",
        "created_at",
    ]
    search_fields = ["title", "department", "location"]
    list_filter = ["status", "employment_type"]
