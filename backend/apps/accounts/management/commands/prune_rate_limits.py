from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.accounts.models import RequestRateLimit


class Command(BaseCommand):
    help = "Remove rate-limit counters that expired more than a day ago."

    def handle(self, *args, **options):
        count, _ = RequestRateLimit.objects.filter(
            expires_at__lt=timezone.now() - timedelta(days=1)
        ).delete()
        self.stdout.write(f"Removed {count} expired rate-limit counters.")
