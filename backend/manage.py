#!/usr/bin/env python
import os
import sys
from django.core.management import execute_from_command_line

if __name__ == "__main__":
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command in {
        "migrate",
        "makemigrations",
        "showmigrations",
        "sqlmigrate",
        "squashmigrations",
    }:
        os.environ["HIRELINE_DB_OPERATION"] = "migrate"
    elif command == "test":
        os.environ["HIRELINE_DB_OPERATION"] = "test"
    execute_from_command_line(sys.argv)
