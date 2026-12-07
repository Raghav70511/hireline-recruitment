from django.http import JsonResponse
from django.views import defaults


def bad_request(request, exception):
    if request.path.startswith("/api/"):
        return JsonResponse({"message": "Invalid request."}, status=400)
    return defaults.bad_request(request, exception)


def permission_denied(request, exception):
    if request.path.startswith("/api/"):
        return JsonResponse({"message": "Access denied."}, status=403)
    return defaults.permission_denied(request, exception)


def not_found(request, exception):
    if request.path.startswith("/api/"):
        return JsonResponse({"message": "Record unavailable."}, status=404)
    return defaults.page_not_found(request, exception)


def server_error(request):
    if request.path.startswith("/api/"):
        return JsonResponse(
            {"message": "The request could not be completed."}, status=500
        )
    return defaults.server_error(request)


def csrf_failure(request, reason=""):
    if request.path.startswith("/api/"):
        return JsonResponse(
            {"message": "Refresh the page and retry with a valid security token."},
            status=403,
        )
    from django.views.csrf import csrf_failure as default_failure

    return default_failure(request, reason=reason)
