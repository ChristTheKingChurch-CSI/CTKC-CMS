import sys
sys.path = ["/d/CTKC-CMS/backend/venv/Lib/site-packages", "/d/CTKC-CMS/backend"]
import os
os.environ["DJANGO_SETTINGS_MODULE"] = "cms_backend.settings"
import django
print("django version:", django.get_version())
print("django path:", django.__file__)
django.setup()
from django.contrib.auth import get_user_model
User = get_user_model()
print("=== auth_user rows ===")
for u in User.objects.all().values("username","is_active","is_staff"):
    print(u)
print("=== authtoken rows ===")
from rest_framework.authtoken.models import Token
for t in Token.objects.all().values("user_id","key"):
    print(t)
