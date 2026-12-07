import os
from unittest.mock import patch
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase
from config.database import database_settings


class DatabaseSettingsTests(SimpleTestCase):
    def setUp(self):
        url = "postgresql://user@ep-test-pooler.region.neon.tech/app?sslmode=require&channel_binding=require"
        self.enterContext(
            patch.dict(
                os.environ,
                {
                    "DATABASE_URL": url,
                    "DIRECT_DATABASE_URL": url.replace("-pooler.", "."),
                },
                clear=True,
            )
        )

    def test_runtime_and_migrations_use_matching_endpoints(self):
        pooled = database_settings()
        self.assertTrue(pooled["DISABLE_SERVER_SIDE_CURSORS"])
        self.assertIsNone(pooled["OPTIONS"]["prepare_threshold"])
        os.environ["HIRELINE_DB_OPERATION"] = "migrate"
        direct = database_settings()
        self.assertNotEqual(pooled["HOST"], direct["HOST"])
        for db in (direct, pooled):
            self.assertEqual(db["NAME"], "app")
            self.assertEqual(db["OPTIONS"]["channel_binding"], "require")
            self.assertEqual(db["OPTIONS"]["sslmode"], "require")
        os.environ["DIRECT_DATABASE_URL"] = os.environ["DATABASE_URL"]
        with self.assertRaises(ImproperlyConfigured):
            database_settings()

    def test_tests_require_local_database(self):
        os.environ["HIRELINE_DB_OPERATION"] = "test"
        with self.assertRaises(ImproperlyConfigured):
            database_settings()
        os.environ["TEST_DATABASE_URL"] = "postgresql://dev@localhost/dev"
        self.assertEqual(database_settings()["HOST"], "localhost")
