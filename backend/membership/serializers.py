from rest_framework import serializers

from .models import Family, FamilyDocument, Member, RelationshipType, DocumentType


class RelationshipTypeSerializer(serializers.ModelSerializer):
    relationship_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = RelationshipType
        fields = ['relationship_id', 'name']


class DocumentTypeSerializer(serializers.ModelSerializer):
    document_type_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = DocumentType
        fields = ['document_type_id', 'name']


class MemberSerializer(serializers.ModelSerializer):
    relationship_id = serializers.PrimaryKeyRelatedField(
        source='relationship', queryset=RelationshipType.objects.all()
    )
    relationship_name = serializers.CharField(source='relationship.name', read_only=True)
    family_id = serializers.IntegerField(read_only=True)
    member_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Member
        fields = [
            'member_id', 'family_id', 'sl_no', 'name',
            'relationship_id', 'relationship_name',
            'gender', 'dob', 'dow', 'occupation',
            'baptism_place', 'baptism_date', 'is_baptised',
            'confirmation_place', 'confirmation_date', 'is_confirmed',
            'membership_type', 'membership_start_date', 'membership_start_year',
            'membership_end_date', 'is_expired', 'dod', 'photo_url',
            'transfer_status', 'transfer_church_name', 'transfer_date',
            'transfer_reason', 'transfer_reference_no',
            'transfer_in_document_url', 'transfer_out_document_url',
            'phone_number', 'whatsapp_number', 'email', 'primary_contact_type',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, attrs):
        # keep sl_no unique within family friendly
        return attrs


class MemberWriteSerializer(MemberSerializer):
    """Nested create/update support handled in FamilySerializer."""

    member_id = serializers.IntegerField(required=False)


class FamilyDocumentSerializer(serializers.ModelSerializer):
    family_id = serializers.IntegerField(read_only=True)
    document_id = serializers.IntegerField(read_only=True)
    document_type_id = serializers.PrimaryKeyRelatedField(
        source='document_type', queryset=DocumentType.objects.all()
    )
    document_type_name = serializers.CharField(source='document_type.name', read_only=True)

    class Meta:
        model = FamilyDocument
        fields = [
            'document_id', 'family_id', 'document_type_id', 'document_type_name',
            'file_url', 'issued_date', 'description', 'uploaded_at', 'uploaded_by',
        ]
        read_only_fields = ['uploaded_at']


class FamilySerializer(serializers.ModelSerializer):
    family_id = serializers.IntegerField(read_only=True)
    # Never client-writable: assigned server-side on approval only.
    membership_number = serializers.CharField(read_only=True)
    # Method fields so soft-deleted rows are excluded from nested output.
    members = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()
    head_of_family_name = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Family
        fields = [
            'family_id', 'membership_number', 'address', 'google_maps_link',
            'subscription_amount', 'any_other_info', 'is_approved',
            'approval_document_url', 'is_active', 'is_deleted', 'deleted_at', 'deleted_by',
            'members', 'documents', 'head_of_family_name', 'member_count',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at', 'is_deleted', 'deleted_at', 'deleted_by']

    def get_members(self, obj):
        qs = obj.members.filter(is_deleted=False).order_by('sl_no')
        return MemberSerializer(qs, many=True, context=self.context).data

    def get_documents(self, obj):
        qs = obj.documents.filter(is_deleted=False).order_by('document_id')
        return FamilyDocumentSerializer(qs, many=True, context=self.context).data

    def get_head_of_family_name(self, obj):
        head = obj.members.filter(relationship__name__iexact='Head of the Family', is_deleted=False).first()
        if not head:
            head = obj.members.filter(is_deleted=False).order_by('sl_no').first()
        return head.name if head else None

    def get_member_count(self, obj):
        return obj.members.filter(is_deleted=False).count()
