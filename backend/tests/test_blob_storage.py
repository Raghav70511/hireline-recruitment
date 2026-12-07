from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
import json

from django.core.files.base import ContentFile
from django.test import SimpleTestCase, TestCase, override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.documents.models import Document
from portal.ai import agent, tools
from common.blob_storage import PrivateBlobStorage


class BlobStorageTests(SimpleTestCase):
    @patch("common.blob_storage.blob")
    def test_private_upload_and_read_preserve_bytes_and_extension(self, blob):
        storage = PrivateBlobStorage()
        content = ContentFile(b"confidential policy", name="policy.txt")
        blob.put_blob.side_effect = lambda name, *args, **kwargs: SimpleNamespace(
            pathname=name
        )
        name = storage.save("documents/policy.txt", content, max_length=100)
        self.assertTrue(name.startswith("documents/"))
        self.assertTrue(name.endswith(".txt"))
        self.assertLessEqual(len(name), 100)
        self.assertEqual(blob.put_blob.call_args.kwargs["access"], "private")
        self.assertEqual(blob.put_blob.call_args.kwargs["content_length"], content.size)
        blob.get_blob.return_value = SimpleNamespace(body=b"confidential policy")
        self.assertEqual(storage.open(name).read(), b"confidential policy")
        blob.get_blob.assert_called_once_with(name, access="private")
        with self.assertRaises(ValueError):
            storage.url(name)


@override_settings(
    STORAGES={
        "default": {"BACKEND": "common.blob_storage.PrivateBlobStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }
)
class RemotePolicyTests(TestCase):
    @patch("common.blob_storage.blob")
    def test_pdf_indexing_retrieval_and_citations_use_remote_bytes(self, blob):
        files = {}

        def upload(name, content, **kwargs):
            files[name] = content.read()
            return SimpleNamespace(pathname=name)

        blob.put_blob.side_effect = upload
        blob.get_blob.side_effect = lambda name, **kwargs: SimpleNamespace(
            body=files[name]
        )
        user = User.objects.create_user(
            "staff@example.test", role="Recruiter", full_name="Staff"
        )
        api = APIClient()
        api.force_login(user)
        sample = (
            Path(__file__).resolve().parents[2]
            / "docs/demo-policies/Interview Policy.pdf"
        )
        data = sample.read_bytes()
        with patch.object(
            PrivateBlobStorage,
            "path",
            side_effect=AssertionError("Local paths are unavailable"),
        ):
            response = api.post(
                "/api/documents", {"file": SimpleUploadedFile("interview.pdf", data)}
            )
            self.assertEqual(response.status_code, 200, response.content)
            doc = Document.objects.get()
            self.assertEqual(doc.status, "Ready", doc.processing_error)
            records = tools.execute(
                "search_documents", '{"query":"two interview rounds"}', user
            )["records"]
            self.assertTrue(records)
            reply = agent.render(
                json.dumps(
                    {
                        "answer": "policy",
                        "quotes": [
                            {"id": records[0]["id"], "quote": records[0]["excerpt"]}
                        ],
                    }
                ),
                {r["id"]: r for r in records},
                [],
                False,
            )
            self.assertEqual(reply["documentSources"][0]["documentId"], str(doc.pk))
            download = api.get("/api/files/policy/" + str(doc.pk))
            self.assertEqual(b"".join(download.streaming_content), data)
        candidate = User.objects.create_user(
            "candidate@example.test", role="Candidate", full_name="Candidate"
        )
        api.force_login(candidate)
        self.assertEqual(api.get("/api/files/policy/" + str(doc.pk)).status_code, 404)
