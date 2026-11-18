from django.db import models
from django.core.validators import RegexValidator
from django.utils import timezone

HEAD_OF_FAMILY = 'Head of the Family'

# A member has left once the status AND the clearance document are both recorded.
LEFT_BY_TRANSFER = models.Q(
    transfer_status='Transferred Out',
    transfer_out_document_url__isnull=False,
)


class MemberQuerySet(models.QuerySet):
    def active(self):
        return self.filter(is_deleted=False).exclude(LEFT_BY_TRANSFER)

    def former(self):
        return self.filter(LEFT_BY_TRANSFER, is_deleted=False)


class RelationshipType(models.Model):
    relationship_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=30, unique=True)

    class Meta:
        db_table = 'relationship_types'

    def __str__(self):
        return self.name


class DocumentType(models.Model):
    document_type_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=50, unique=True)

    class Meta:
        db_table = 'document_types'

    def __str__(self):
        return self.name


class Family(models.Model):
    family_id = models.AutoField(primary_key=True)
    membership_number = models.CharField(max_length=10, unique=True, null=True, blank=True)
    address = models.CharField(max_length=500)
    google_maps_link = models.CharField(max_length=500, null=True, blank=True)
    subscription_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    any_other_info = models.TextField(null=True, blank=True)
    is_approved = models.BooleanField(default=False)
    approval_document_url = models.CharField(max_length=255, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.CharField(max_length=50, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.CharField(max_length=50, null=True, blank=True)
    updated_by = models.CharField(max_length=50, null=True, blank=True)

    class Meta:
        db_table = 'families'
        constraints = [
            models.CheckConstraint(
                condition=models.Q(is_approved=False) | models.Q(approval_document_url__isnull=False),
                name='chk_families_approved_doc'
            )
        ]

    def __str__(self):
        return f"Family {self.family_id} ({self.membership_number or 'Unapproved'})"

    def head_member(self):
        active = self.members.active()
        head = active.filter(relationship__name__iexact=HEAD_OF_FAMILY).first()
        return head or active.order_by('sl_no').first()


class Member(models.Model):
    GENDER_CHOICES = [
        ('Male', 'Male'),
        ('Female', 'Female'),
        ('Other', 'Other'),
    ]

    MEMBERSHIP_TYPE_CHOICES = [
        ('Regular', 'Regular'),
        ('Guest', 'Guest'),
    ]

    TRANSFER_STATUS_CHOICES = [
        ('None', 'None'),
        ('Transferred In', 'Transferred In'),
        ('Transferred Out', 'Transferred Out'),
    ]

    PRIMARY_CONTACT_CHOICES = [
        ('Phone', 'Phone'),
        ('WhatsApp', 'WhatsApp'),
    ]

    name_validator = RegexValidator(
        regex=r'^[A-Za-z. ]+$',
        message='Name must contain only letters, dots, and spaces.'
    )
    phone_validator = RegexValidator(
        regex=r'^[0-9]{10}$',
        message='Phone number must be exactly 10 digits.'
    )

    objects = MemberQuerySet.as_manager()

    member_id = models.AutoField(primary_key=True)
    family = models.ForeignKey(
        Family,
        on_delete=models.CASCADE,
        db_column='family_id',
        related_name='members'
    )
    sl_no = models.SmallIntegerField()
    name = models.CharField(max_length=50, validators=[name_validator])
    relationship = models.ForeignKey(
        RelationshipType,
        on_delete=models.PROTECT,
        db_column='relationship_id',
        related_name='members'
    )
    gender = models.CharField(max_length=10, choices=GENDER_CHOICES, null=True, blank=True)
    dob = models.DateField(null=True, blank=True)
    dow = models.DateField(null=True, blank=True)  # Date of Wedding
    occupation = models.CharField(max_length=50, null=True, blank=True)
    baptism_place = models.CharField(max_length=50, null=True, blank=True)
    baptism_date = models.DateField(null=True, blank=True)
    is_baptised = models.BooleanField(null=True, blank=True)
    confirmation_place = models.CharField(max_length=50, null=True, blank=True)
    confirmation_date = models.DateField(null=True, blank=True)
    is_confirmed = models.BooleanField(null=True, blank=True)
    membership_type = models.CharField(
        max_length=10,
        choices=MEMBERSHIP_TYPE_CHOICES,
        default='Regular'
    )
    membership_start_date = models.DateField(null=True, blank=True)
    membership_start_year = models.SmallIntegerField(null=True, blank=True)
    membership_end_date = models.DateField(null=True, blank=True)
    is_expired = models.BooleanField(default=False)
    dod = models.DateField(null=True, blank=True)
    photo_url = models.CharField(max_length=255, null=True, blank=True)
    transfer_status = models.CharField(
        max_length=20,
        choices=TRANSFER_STATUS_CHOICES,
        default='None'
    )
    transfer_church_name = models.CharField(max_length=100, null=True, blank=True)
    transfer_date = models.DateField(null=True, blank=True)
    transfer_reason = models.CharField(max_length=200, null=True, blank=True)
    transfer_reference_no = models.CharField(max_length=30, null=True, blank=True)
    transfer_in_document_url = models.CharField(max_length=255, null=True, blank=True)
    transfer_out_document_url = models.CharField(max_length=255, null=True, blank=True)
    phone_number = models.CharField(
        max_length=10,
        validators=[phone_validator],
        null=True,
        blank=True
    )
    whatsapp_number = models.CharField(
        max_length=10,
        validators=[phone_validator],
        null=True,
        blank=True
    )
    email = models.CharField(max_length=100, null=True, blank=True)
    primary_contact_type = models.CharField(
        max_length=10,
        choices=PRIMARY_CONTACT_CHOICES,
        null=True,
        blank=True
    )
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.CharField(max_length=50, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.CharField(max_length=50, null=True, blank=True)
    updated_by = models.CharField(max_length=50, null=True, blank=True)

    class Meta:
        db_table = 'members'
        constraints = [
            # Removed and transferred-out members keep their row but give up the slot.
            models.UniqueConstraint(
                fields=['family', 'sl_no'],
                condition=models.Q(is_deleted=False) & (
                    ~models.Q(transfer_status='Transferred Out')
                    | models.Q(transfer_out_document_url__isnull=True)
                ),
                name='unique_family_sl_no'
            ),
            models.CheckConstraint(
                condition=models.Q(sl_no__gte=1, sl_no__lte=10),
                name='chk_sl_no_range'
            ),
            models.CheckConstraint(
                condition=models.Q(gender__in=['Male', 'Female', 'Other']) | models.Q(gender__isnull=True),
                name='chk_member_gender'
            ),
            models.CheckConstraint(
                condition=models.Q(membership_type__in=['Regular', 'Guest']),
                name='chk_membership_type'
            ),
            models.CheckConstraint(
                condition=models.Q(transfer_status__in=['None', 'Transferred In', 'Transferred Out']),
                name='chk_transfer_status'
            ),
            models.CheckConstraint(
                condition=models.Q(primary_contact_type__in=['Phone', 'WhatsApp']) | models.Q(primary_contact_type__isnull=True),
                name='chk_primary_contact_type'
            ),
            models.CheckConstraint(
                condition=models.Q(transfer_status='None') | (
                    models.Q(transfer_church_name__isnull=False) & models.Q(transfer_date__isnull=False)
                ),
                name='chk_transfer_status_fields'
            ),
            models.CheckConstraint(
                condition=(models.Q(is_expired=False) & ~models.Q(transfer_status='Transferred Out')) | models.Q(membership_end_date__isnull=False),
                name='chk_expired_or_transferred_out'
            ),
            models.CheckConstraint(
                condition=~models.Q(primary_contact_type='WhatsApp') | models.Q(whatsapp_number__isnull=False),
                name='chk_whatsapp_primary_contact'
            ),
            models.CheckConstraint(
                condition=models.Q(membership_start_date__isnull=False) | models.Q(membership_start_year__isnull=False),
                name='chk_membership_start'
            )
        ]
        indexes = [
            models.Index(fields=['family'], name='idx_members_family_id')
        ]

    def __str__(self):
        return f"{self.name} (Family {self.family_id}, SL {self.sl_no})"


class FamilyDocument(models.Model):
    document_id = models.AutoField(primary_key=True)
    family = models.ForeignKey(
        Family,
        on_delete=models.CASCADE,
        db_column='family_id',
        related_name='documents'
    )
    document_type = models.ForeignKey(
        DocumentType,
        on_delete=models.PROTECT,
        db_column='document_type_id',
        related_name='family_documents'
    )
    file_url = models.CharField(max_length=255)
    issued_date = models.DateField(null=True, blank=True)
    description = models.CharField(max_length=200, null=True, blank=True)
    uploaded_at = models.DateTimeField(default=timezone.now)
    uploaded_by = models.CharField(max_length=50, null=True, blank=True)
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.CharField(max_length=50, null=True, blank=True)

    class Meta:
        db_table = 'family_documents'
        indexes = [
            models.Index(fields=['family'], name='idx_family_docs_family_id')
        ]

    def __str__(self):
        return f"Document {self.document_id} - Family {self.family_id}"
