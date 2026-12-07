import posixpath
from pathlib import PurePosixPath
from uuid import uuid4

from django.core.exceptions import SuspiciousFileOperation
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from vercel.blob import BlobNotFoundError
from vercel.blob import sync as blob


class PrivateBlobStorage(Storage):
    """Durable private files delivered through the authorized Django endpoints."""

    def get_available_name(self, name, max_length=None):
        directory, filename = posixpath.split(name)
        name = posixpath.join(directory, uuid4().hex + PurePosixPath(filename).suffix)
        if max_length and len(name) > max_length:
            raise SuspiciousFileOperation("Private file reference is too long.")
        return name

    def _save(self, name, content):
        result = blob.put_blob(
            name, content, access="private", content_length=content.size
        )
        return result.pathname

    def _open(self, name, mode="rb"):
        if mode != "rb":
            raise ValueError("Private files can only be opened for binary reading.")
        return ContentFile(blob.get_blob(name, access="private").body, name=name)

    def exists(self, name):
        try:
            blob.head_blob(name)
        except BlobNotFoundError:
            return False
        return True

    def size(self, name):
        return blob.head_blob(name).size

    def delete(self, name):
        blob.delete_blob(name)

    def url(self, name):
        raise ValueError("Private files require authorized delivery.")
