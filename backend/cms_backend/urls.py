from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from accounts import views as accounts_views
from finance import views as finance_views
from membership import views as membership_views
from .uploads import FileUploadView

router = DefaultRouter(trailing_slash=False)
router.register(r'families', membership_views.FamilyViewSet, basename='family')
router.register(r'receipts', finance_views.ReceiptViewSet, basename='receipt')
router.register(r'treasurers', finance_views.TreasurerViewSet, basename='treasurer')

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include(router.urls)),
    path('api/auth/login', accounts_views.LoginView.as_view()),
    path('api/auth/logout', accounts_views.LogoutView.as_view()),
    path('api/auth/me', accounts_views.MeView.as_view()),
    path('api/uploads', FileUploadView.as_view()),
    path('api/relationship-types', membership_views.RelationshipTypeList.as_view()),
    path('api/document-types', membership_views.DocumentTypeList.as_view()),
    path('api/members', membership_views.MemberDirectoryView.as_view()),
    path('api/contribution-categories', finance_views.ContributionCategoryList.as_view()),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
