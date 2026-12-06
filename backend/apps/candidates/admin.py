from django.contrib import admin
from common.admin import InspectionAdmin
from .models import CandidateProfile, Resume, SavedJob


@admin.register(CandidateProfile)
class CandidateProfileAdmin(InspectionAdmin):
    list_display = ["full_name", "email", "user", "availability", "created_at"]
    search_fields = ["full_name", "email"]
    list_filter = ["availability"]


@admin.register(Resume)
class ResumeAdmin(InspectionAdmin):
    list_display = ["original_filename", "profile", "size", "is_default", "created_at"]
    search_fields = ["original_filename", "profile__email"]
    list_filter = ["is_default"]
    exclude = ["file"]


@admin.register(SavedJob)
class SavedJobAdmin(InspectionAdmin):
    list_display = ["profile", "job", "created_at"]
    search_fields = ["profile__email", "job__title"]
    list_filter = ["created_at"]
