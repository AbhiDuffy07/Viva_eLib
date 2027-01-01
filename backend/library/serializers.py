from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Book, Loan, QueueEntry, User


class RegisterSerializer(serializers.ModelSerializer):
    """New accounts are always members: role is not a field here, so it cannot be sent."""

    password = serializers.CharField(write_only=True, validators=[validate_password])

    class Meta:
        model = User
        fields = ["username", "first_name", "email", "password"]

    def create(self, data):
        return User.objects.create_user(**data)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "first_name", "email", "role"]
        read_only_fields = ["id", "username", "first_name", "email"]


class BookSerializer(serializers.ModelSerializer):
    free_copies = serializers.IntegerField(read_only=True)
    waiting = serializers.IntegerField(read_only=True)

    class Meta:
        model = Book
        fields = [
            "id", "title", "author", "genre", "year", "description",
            "total_copies", "free_copies", "waiting",
        ]


class LoanSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    reader = serializers.SerializerMethodField()
    fee_paise = serializers.IntegerField(source="fee_so_far", read_only=True)

    class Meta:
        model = Loan
        fields = [
            "id", "book", "book_title", "book_author", "reader",
            "borrowed_on", "due_on", "returned_on", "fee_paise",
        ]

    def get_reader(self, loan):
        return loan.user.first_name or loan.user.username


class QueueSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    place = serializers.SerializerMethodField()

    class Meta:
        model = QueueEntry
        fields = ["id", "book", "book_title", "book_author", "status", "hold_until", "place"]

    def get_place(self, entry):
        """1 means next in line."""
        return QueueEntry.objects.filter(
            book=entry.book_id, status=QueueEntry.Status.WAITING, id__lte=entry.id
        ).count()
