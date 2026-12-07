"""Django PostgreSQL configuration for web requests and management commands."""

import os

from django.core.exceptions import ImproperlyConfigured
from psycopg import ProgrammingError
from psycopg.conninfo import conninfo_to_dict


def from_url(url):
    if not url.startswith(("postgres://", "postgresql://")):
        raise ImproperlyConfigured("Expected a PostgreSQL connection URL.")
    try:
        params = conninfo_to_dict(url)
    except ProgrammingError:
        raise ImproperlyConfigured("Invalid PostgreSQL connection URL.") from None
    required = ("host", "dbname", "user")
    if not all(params.get(key) for key in required):
        raise ImproperlyConfigured("PostgreSQL URL requires a host, database and user.")
    return {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": params.pop("host"),
        "NAME": params.pop("dbname"),
        "USER": params.pop("user"),
        "PASSWORD": params.pop("password", ""),
        "PORT": params.pop("port", "5432"),
        "OPTIONS": {"connect_timeout": 5, **params},
    }


def local_test_database(db):
    host = db["HOST"]
    if not (host in {"localhost", "127.0.0.1", "::1"} or host.startswith("/")):
        raise ImproperlyConfigured(
            "Set TEST_DATABASE_URL to a local PostgreSQL database for tests."
        )
    return db


def database_settings():
    mode = os.getenv("HIRELINE_DB_OPERATION", "runtime")
    url = os.getenv("DATABASE_URL")
    if mode == "test" and os.getenv("TEST_DATABASE_URL"):
        return local_test_database(from_url(os.environ["TEST_DATABASE_URL"]))
    if url:
        db = from_url(url)
        if mode == "migrate":
            direct_url = os.getenv("DIRECT_DATABASE_URL")
            if not direct_url:
                raise ImproperlyConfigured(
                    "DIRECT_DATABASE_URL is required for migrations."
                )
            direct = from_url(direct_url)
            if db["HOST"].endswith(".neon.tech"):
                host, _, domain = db["HOST"].partition(".")
                if (
                    direct["HOST"] != host.removesuffix("-pooler") + "." + domain
                    or direct["NAME"] != db["NAME"]
                ):
                    raise ImproperlyConfigured(
                        "The Neon migration URL must target the same endpoint and database without pooling."
                    )
            return direct
        if mode == "test":
            return local_test_database(db)
        db.update(CONN_MAX_AGE=0, DISABLE_SERVER_SIDE_CURSORS=True)
        db["OPTIONS"]["prepare_threshold"] = None
        return db

    db = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ["DB_NAME"],
        "USER": os.environ["DB_USER"],
        "PASSWORD": os.environ["DB_PASSWORD"],
        "HOST": os.environ["DB_HOST"],
        "PORT": os.getenv("DB_PORT", "5432"),
        "OPTIONS": {"connect_timeout": 5},
    }
    return local_test_database(db) if mode == "test" else db
