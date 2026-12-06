from django.contrib import admin


class InspectionAdmin(admin.ModelAdmin):
    """Use ORM commands for fixtures and native permissions for staff inspection."""

    list_select_related = True

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
