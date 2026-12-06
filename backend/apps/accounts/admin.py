from django.contrib import admin
from common.admin import InspectionAdmin
from .models import User


@admin.register(User)
class UserAdmin(InspectionAdmin):
    list_display = ["email", "full_name", "role", "is_active", "is_staff"]
    search_fields = ["email", "full_name"]
    list_filter = ["role", "is_active", "is_staff"]
    exclude = ["password", "groups", "user_permissions"]
