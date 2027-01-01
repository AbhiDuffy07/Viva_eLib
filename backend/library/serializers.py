from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from . import isbn
from .models import Book, Library, Loan, Mark, Membership, Place, QueueEntry, User


class RegisterSerializer(serializers.ModelSerializer):
    """New accounts are always members: role is not a field here, so it cannot be sent."""

    password = serializers.CharField(write_only=True, validators=[validate_password])

    class Meta:
        model = User
        fields = ["username", "first_name", "email", "password"]

    def create(self, data):
        return User.objects.create_user(**data)


class UserSerializer(serializers.ModelSerializer):
    library_name = serializers.CharField(source="library.name", read_only=True, default=None)

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "email", "role", "library", "library_name"]
        read_only_fields = ["id", "username", "first_name", "email", "library"]


class CardSerializer(serializers.ModelSerializer):
    library_name = serializers.CharField(source="library.name", read_only=True)
    city = serializers.CharField(source="library.city", read_only=True)
    number = serializers.CharField(read_only=True)

    class Meta:
        model = Membership
        fields = ["library", "library_name", "city", "number", "joined_on"]


class LibrarySerializer(serializers.ModelSerializer):
    titles = serializers.IntegerField(read_only=True)
    copies = serializers.IntegerField(read_only=True)

    class Meta:
        model = Library
        fields = ["id", "name", "city", "address", "titles", "copies"]
        validators = []  # services.open_library gives a friendlier answer for a repeated name


class BookSerializer(serializers.ModelSerializer):
    free_copies = serializers.IntegerField(read_only=True)
    waiting = serializers.IntegerField(read_only=True)
    library_name = serializers.CharField(source="library.name", read_only=True)
    isbn = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_isbn(self, text):
        if text.strip() and not isbn.clean(text):
            raise serializers.ValidationError("This ISBN has a wrong digit. Check the back of the book.")
        return isbn.clean(text)

    class Meta:
        model = Book
        read_only_fields = ["library"]
        fields = [
            "id", "library", "library_name", "title", "author", "genre", "year", "description",
            "isbn", "total_copies", "free_copies", "waiting",
        ]


class LoanSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    library_name = serializers.CharField(source="book.library.name", read_only=True)
    reader = serializers.SerializerMethodField()
    fee_paise = serializers.IntegerField(source="fee_so_far", read_only=True)

    class Meta:
        model = Loan
        fields = [
            "id", "book", "book_title", "book_author", "library_name", "reader",
            "borrowed_on", "due_on", "returned_on", "fee_paise",
        ]

    def get_reader(self, loan):
        return loan.user.first_name or loan.user.username


class QueueSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    library_name = serializers.CharField(source="book.library.name", read_only=True)
    place = serializers.SerializerMethodField()

    class Meta:
        model = QueueEntry
        fields = [
            "id", "book", "book_title", "book_author", "library_name",
            "status", "hold_until", "place",
        ]

    def get_place(self, entry):
        """1 means next in line."""
        return QueueEntry.objects.filter(
            book=entry.book_id, status=QueueEntry.Status.WAITING, id__lte=entry.id
        ).count()


class PlaceSerializer(serializers.ModelSerializer):
    percent = serializers.IntegerField(min_value=0, max_value=100)
    position = serializers.FloatField(min_value=0)

    class Meta:
        model = Place
        fields = ["kind", "item_id", "title", "author", "cover", "part", "position", "percent", "updated_at"]
        read_only_fields = ["kind", "item_id", "title", "author", "cover"]


class MarkSerializer(serializers.ModelSerializer):
    class Meta:
        model = Mark
        fields = [
            "id", "kind", "ebook_id", "book_title", "part", "paragraph",
            "start", "end", "quote", "note", "made_at",
        ]
        read_only_fields = ["ebook_id", "book_title", "quote"]
