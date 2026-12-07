import hashlib
import math
from datetime import timedelta

from django.db import connection
from django.utils import timezone
from apps.accounts.models import RequestRateLimit


def consume(scope, identity, limit, seconds):
    """Atomically count a fixed window across every serverless instance."""
    key = hashlib.sha256(f"{scope}:{identity}".encode()).hexdigest()
    now = timezone.now()
    expires = now + timedelta(seconds=seconds)
    table = connection.ops.quote_name(RequestRateLimit._meta.db_table)
    with connection.cursor() as cursor:
        cursor.execute(
            f"""INSERT INTO {table} (key, requests, expires_at)
                VALUES (%s, 1, %s)
                ON CONFLICT (key) DO UPDATE SET
                    requests = CASE WHEN {table}.expires_at <= %s THEN 1
                        ELSE LEAST({table}.requests + 1, %s) END,
                    expires_at = CASE WHEN {table}.expires_at <= %s
                        THEN EXCLUDED.expires_at ELSE {table}.expires_at END
                RETURNING requests, expires_at""",
            [key, expires, now, limit + 1, now],
        )
        count, expires = cursor.fetchone()
    return count <= limit, max(1, math.ceil((expires - now).total_seconds()))
