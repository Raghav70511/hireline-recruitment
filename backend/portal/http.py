from functools import wraps

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


class Problem(Exception):
    def __init__(self, message, status=400):
        self.message, self.status = message, status


def endpoint(methods, roles, *, atomic=True):
    def decorate(fn):
        @api_view(methods)
        @permission_classes([IsAuthenticated])
        @wraps(fn)
        def view(request, **kwargs):
            if request.user.portal_role not in roles:
                return Response({"message": "Access denied."}, status=403)
            try:
                if request.method in ("POST", "PATCH", "DELETE") and not isinstance(
                    request.data, dict
                ):
                    raise Problem("Send an object containing the request fields.")
                if not atomic or request.method in ("GET", "HEAD", "OPTIONS"):
                    return Response(fn(request, **kwargs))
                with transaction.atomic():
                    result = fn(request, **kwargs)
                return Response(result)
            except Problem as e:
                return Response({"message": e.message}, status=e.status)
            except ObjectDoesNotExist:
                return Response({"message": "Record unavailable."}, status=404)
            except ProtectedError:
                return Response(
                    {"message": "This record is referenced by another record."},
                    status=409,
                )
            except IntegrityError:
                return Response(
                    {"message": "A conflicting record already exists."}, status=409
                )
            except ValidationError as e:
                return Response({"message": " · ".join(e.messages)}, status=400)

        return view

    return decorate


STAFF = ("Recruiter", "Viewer")
OWN = ("Candidate",)
ACK = {"ok": True}


def require_writer(user):
    if user.portal_role != "Recruiter":
        raise Problem("Recruiter permission required.", 403)
