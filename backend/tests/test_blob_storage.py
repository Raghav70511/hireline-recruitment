from types import SimpleNamespace
from unittest.mock import patch

from django.core.files.base import ContentFile
from django.test import SimpleTestCase
from common.blob_storage import PrivateBlobStorage


class BlobStorageTests(SimpleTestCase):
    @patch("common.blob_storage.blob")
    def test_private_upload_and_read_preserve_bytes_and_extension(self, blob):
        storage = PrivateBlobStorage()
        content = ContentFile(b"confidential policy", name="policy.txt")
        blob.put_blob.side_effect = lambda name, *args, **kwargs: SimpleNamespace(pathname=name)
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
