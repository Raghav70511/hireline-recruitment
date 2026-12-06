from django.contrib import admin
from common.admin import InspectionAdmin
from .models import Application, ApplicationStageHistory


@admin.register(Application)
class ApplicationAdmin(InspectionAdmin):
    list_display = ["id", "profile", "job", "stage", "source", "created_at"]
    search_fields = ["profile__email", "profile__full_name", "job__title"]
    list_filter = ["stage", "source"]


@admin.register(ApplicationStageHistory)
class ApplicationStageHistoryAdmin(InspectionAdmin):
    list_display = [
        "application",
        "previous_stage",
        "new_stage",
        "changed_by",
        "created_at",
    ]
    search_fields = ["application__profile__email", "application__job__title"]
    list_filter = ["new_stage", "source"]
