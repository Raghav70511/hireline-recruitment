from rest_framework import serializers as s
from apps.candidates.models import Availability


class Submission(s.Serializer):
    name = s.CharField(max_length=200)
    email = s.EmailField()
    phone = s.RegexField(r"^\+?[\d ()-]{7,22}$")
    skills = s.CharField(allow_blank=True, max_length=3000)
    experience = s.DecimalField(max_digits=5, decimal_places=2, min_value=0)
    notice = s.IntegerField(min_value=0, max_value=2147483647)
    availability = s.ChoiceField(choices=Availability.values)
    jobId = s.UUIDField()
    coverLetter = s.CharField(required=False, allow_blank=True, max_length=6000)

    def validate_phone(self, value):
        if not 7 <= sum(c.isdigit() for c in value) <= 15:
            raise s.ValidationError("Enter 7–15 digits.")
        return value


def snapshot(data):
    return {
        k: data[k]
        for k in ("name", "email", "phone", "skills", "notice", "availability")
    } | {"experience": float(data["experience"])}
