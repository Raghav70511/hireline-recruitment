import uuid

from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower, Trim

from common.models import choice_check


class Role(models.TextChoices):
    RECRUITER = "Recruiter"
    CANDIDATE = "Candidate"
    VIEWER = "Viewer"


class RequestRateLimit(models.Model):
    key = models.CharField(primary_key=True, max_length=64)
    requests = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(db_index=True)


class UserManager(BaseUserManager):
    use_in_migrations = True

    def get_by_natural_key(self, email):
        return super().get_by_natural_key(email.strip().lower())

    def create_user(self, email, password=None, **extra):
        if not email or not email.strip():
            raise ValueError("Email is required.")
        user = self.model(email=email.strip().lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        if not extra["is_staff"] or not extra["is_superuser"]:
            raise ValueError("A superuser requires staff and superuser flags.")
        return self.create_user(email, password, **extra)


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = None
    first_name = None
    last_name = None
    full_name = models.CharField(max_length=200)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=12, choices=Role, default=Role.CANDIDATE)
    notifications_enabled = models.BooleanField(default=True)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]
    objects = UserManager()

    class Meta:
        constraints = [
            choice_check("role", Role, "user_known_role"),
            models.CheckConstraint(
                condition=models.Q(email=Lower(Trim("email"))) & ~models.Q(email=""),
                name="user_canonical_email",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        return super().save(*args, **kwargs)

    @property
    def portal_role(self):
        """Django staff use the admin site irrespective of their domain role."""
        return "Admin" if self.is_staff else self.role

    def get_full_name(self):
        return self.full_name

    def get_short_name(self):
        return self.full_name.split(" ", 1)[0]
