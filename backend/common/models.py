import uuid
from django.db import models


class Record(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


def choice_check(field, choices, name):
    return models.CheckConstraint(
        condition=models.Q(**{field + "__in": choices.values}), name=name
    )
