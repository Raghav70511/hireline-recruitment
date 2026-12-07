import json
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.views.decorators.http import require_GET, require_POST
from django.middleware.csrf import get_token
from apps.accounts.models import User, Role
from apps.candidates.models import CandidateProfile
from .read import account


@require_GET
@ensure_csrf_cookie
def me(request):
    response = JsonResponse(
        {"account": account(request.user) if request.user.is_authenticated else None}
    )
    response["X-CSRFToken"] = get_token(request)
    return response


@require_POST
@csrf_protect
def sign_in(request, candidate=False, register=False):
    try:
        data = json.loads(request.body)
        if not isinstance(data, dict):
            raise ValueError
        email = str(data.get("email", "")).strip().lower()
        password = data.get("password", "")
        if not isinstance(password, str) or len(password) > 256:
            raise ValueError
        if register:
            validate_email(email)
            if (
                not data.get("name", "").strip()
                or data.get("terms") is not True
                or data.get("confirm") != password
            ):
                raise ValidationError(
                    "Provide a name, matching passwords and registration consent."
                )
            with transaction.atomic():
                user = User(
                    email=email, full_name=data["name"].strip(), role=Role.CANDIDATE
                )
                validate_password(password, user)
                user.set_password(password)
                user.full_clean()
                user.save()
                CandidateProfile.objects.create(
                    user=user, full_name=user.full_name, email=email
                )
        else:
            user = authenticate(request, email=email, password=password)
            allowed = (Role.CANDIDATE,) if candidate else (Role.RECRUITER, Role.VIEWER)
            if user is None or not user.is_active or user.portal_role not in allowed:
                return JsonResponse(
                    {"message": "Invalid credentials for this portal."}, status=401
                )
        login(request, user)
        request.session.set_expiry(None if data.get("remember") is True else 0)
        response = JsonResponse(account(user))
        response["X-CSRFToken"] = get_token(request)
        return response
    except ValidationError as e:
        return JsonResponse({"message": " · ".join(e.messages)}, status=400)
    except IntegrityError:
        return JsonResponse({"message": "Email already in use."}, status=409)
    except (TypeError, ValueError, AttributeError):
        return JsonResponse({"message": "Invalid sign-in information."}, status=400)


@require_POST
@csrf_protect
def sign_out(request):
    logout(request)
    return JsonResponse({"ok": True})
