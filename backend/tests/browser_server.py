"""Run the Playwright backend against a disposable local PostgreSQL database."""

import os
import signal
from tempfile import TemporaryDirectory
from uuid import uuid4
from django.core.management import call_command
from django.test.utils import setup_databases, teardown_databases
from django.conf import settings
import django


def main():
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.development"
    os.environ["HIRELINE_DB_OPERATION"] = "test"
    django.setup()
    from django.db import connection

    connection.settings_dict["TEST"]["NAME"] = "test_portals_" + uuid4().hex
    with TemporaryDirectory() as media:
        settings.MEDIA_ROOT = media
        settings.LOGIN_RATE_LIMIT = 1000
        settings.REGISTRATION_RATE_LIMIT = 1000
        settings.API_RATE_LIMIT = 10000
        settings.AI_RATE_LIMIT = 1000
        db = setup_databases(verbosity=0, interactive=False)
        try:
            call_command("seed_demo_data")
            from apps.accounts.models import User

            User.objects.create_superuser(
                "admin@example.test",
                os.environ["DEMO_PASSWORD"],
                full_name="Test administrator",
            )
            signal.signal(signal.SIGTERM, lambda *_: exit(0))
            call_command(
                "runserver", "127.0.0.1:8045", use_reloader=False, insecure_serving=True
            )
        finally:
            teardown_databases(db, verbosity=0)


if __name__ == "__main__":
    main()
