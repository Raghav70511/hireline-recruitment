from django.contrib import admin
from common.admin import InspectionAdmin
from .models import Document


@admin.register(Document)
class DocumentAdmin(InspectionAdmin):
    list_display = ["title", "file_type", "status", "archived", "created_at"]
    search_fields = ["title", "original_filename"]
    list_filter = ["status", "file_type", "archived"]
    exclude = ["file"]
