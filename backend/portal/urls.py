from django.urls import path
from . import auth, candidate, recruiter, files, assistant

urlpatterns = [
    path("auth/me", auth.me),
    path("auth/login", auth.sign_in),
    path("auth/candidate/login", auth.sign_in, {"candidate": True}),
    path(
        "auth/candidate/register", auth.sign_in, {"candidate": True, "register": True}
    ),
    path("auth/logout", auth.sign_out),
    path("candidates/import", recruiter.import_candidates),
    path("activity", recruiter.activity),
    path("candidate/workspace", candidate.workspace),
    path("candidate/profile", candidate.profile),
    path("candidate/settings", candidate.settings),
    path("candidate/notifications/read-all", candidate.notifications),
    path("candidate/notifications/<uuid:pk>", candidate.notifications),
    path("files/<str:kind>/<uuid:pk>", files.download),
    path("assistant/conversations", assistant.history),
    path("assistant/chat", assistant.chat),
    path("assistant/actions/<uuid:pk>/<str:decision>", assistant.action),
]
for route, view in [
    ("jobs", recruiter.jobs),
    ("candidates", recruiter.candidates),
    ("documents", files.documents),
    ("candidate/resumes", files.resumes),
    ("candidate/saved-jobs", candidate.saved),
    ("candidate/applications", candidate.applications),
]:
    urlpatterns.extend([path(route, view), path(route + "/<uuid:pk>", view)])
