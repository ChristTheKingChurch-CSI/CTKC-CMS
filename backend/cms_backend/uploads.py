"""Generic file upload endpoint.

Files are stored on local disk under ``MEDIA_ROOT`` and the response returns a
host-independent relative path (e.g. ``/media/approvals/<uuid>.pdf``), which is
then written into the existing VARCHAR path columns by the client. No model or
database change is involved.
"""

import os
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

ALLOWED_EXTENSIONS = {'.pdf', '.jpg', '.jpeg', '.png', '.webp'}
ALLOWED_FOLDERS = {'approvals', 'documents', 'photos', 'transfers', 'signatures'}


class FileUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get('file')
        if upload is None:
            return Response({'detail': 'No file provided.'}, status=status.HTTP_400_BAD_REQUEST)

        folder = str(request.data.get('folder') or 'documents').strip().lower()
        if folder not in ALLOWED_FOLDERS:
            return Response(
                {'detail': f'Unknown upload folder "{folder}".'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ext = os.path.splitext(upload.name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            return Response(
                {'detail': f'Unsupported file type "{ext or upload.name}".'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_bytes = getattr(settings, 'MAX_UPLOAD_SIZE_BYTES', 10 * 1024 * 1024)
        if upload.size > max_bytes:
            return Response(
                {'detail': f'File exceeds the {max_bytes // (1024 * 1024)} MB limit.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        name = f'{folder}/{uuid.uuid4().hex}{ext}'
        saved = default_storage.save(name, upload)
        return Response(
            {'path': f'{settings.MEDIA_URL}{saved}'},
            status=status.HTTP_201_CREATED,
        )
