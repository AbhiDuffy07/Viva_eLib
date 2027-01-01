"""The API. Each view checks who is asking, calls a rule in services.py and returns JSON."""

from datetime import timedelta

from django.db.models import Count, F, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from . import ebooks, services
from .models import Book, Loan, QueueEntry, User
from .permissions import IsAdmin, IsLibrarian, ReadAnyoneWriteLibrarian
from .serializers import (
    BookSerializer,
    LoanSerializer,
    QueueSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _count(model, **filters):
    """A count per book, done inside the database, so a list of 24 books is still one query."""
    rows = model.objects.filter(book=OuterRef("pk"), **filters).order_by().values("book")
    return Coalesce(Subquery(rows.annotate(n=Count("pk")).values("n")), 0)


def books_with_counts():
    return Book.objects.annotate(
        out=_count(Loan, returned_on__isnull=True),
        held=_count(QueueEntry, status="ready"),
        waiting=_count(QueueEntry, status="waiting"),
    ).annotate(free_copies=F("total_copies") - F("out") - F("held"))


def _obey(rule, *args):
    """Run a library rule. A broken rule becomes 409 Conflict with a message for the reader."""
    try:
        return rule(*args), None
    except services.RuleBroken as no:
        return None, Response({"detail": str(no)}, status=status.HTTP_409_CONFLICT)


# --- Accounts ---------------------------------------------------------------


class Login(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class Register(generics.CreateAPIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"
    serializer_class = RegisterSerializer


@api_view(["GET"])
def me(request):
    return Response(UserSerializer(request.user).data)


class Users(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = UserSerializer
    queryset = User.objects.order_by("username")


class ChangeRole(generics.UpdateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = UserSerializer
    queryset = User.objects.all()
    http_method_names = ["patch"]

    def update(self, request, *args, **kwargs):
        if self.get_object() == request.user:
            return Response(
                {"detail": "You cannot change your own role."}, status=status.HTTP_409_CONFLICT
            )
        return super().update(request, *args, **kwargs)


# --- Books ------------------------------------------------------------------


class Books(generics.ListCreateAPIView):
    permission_classes = [ReadAnyoneWriteLibrarian]
    serializer_class = BookSerializer

    def get_queryset(self):
        books = books_with_counts().order_by("title")
        if text := self.request.query_params.get("search", "").strip():
            books = books.filter(Q(title__icontains=text) | Q(author__icontains=text))
        if genre := self.request.query_params.get("genre"):
            books = books.filter(genre=genre)
        return books


class OneBook(generics.RetrieveUpdateAPIView):
    permission_classes = [ReadAnyoneWriteLibrarian]
    serializer_class = BookSerializer
    http_method_names = ["get", "patch"]

    def get_queryset(self):
        return books_with_counts()

    def perform_update(self, serializer):
        book = serializer.save()
        services.copies_changed(book.pk)


@api_view(["GET"])
@permission_classes([AllowAny])
def genres(request):
    return Response(Book.objects.order_by("genre").values_list("genre", flat=True).distinct())


@api_view(["POST"])
def borrow(request, pk):
    get_object_or_404(Book, pk=pk)
    loan, no = _obey(services.borrow, request.user, pk)
    return no or Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def join_queue(request, pk):
    get_object_or_404(Book, pk=pk)
    entry, no = _obey(services.join_queue, request.user, pk)
    return no or Response(QueueSerializer(entry).data, status=status.HTTP_201_CREATED)


# --- A reader's own books ---------------------------------------------------


@api_view(["GET"])
def my_books(request):
    queue = request.user.queue.filter(status__in=["waiting", "ready"]).select_related("book")
    return Response(
        {
            "loans": LoanSerializer(
                request.user.loans.select_related("book", "user"), many=True
            ).data,
            "queue": QueueSerializer(queue, many=True).data,
        }
    )


@api_view(["DELETE"])
def leave_queue(request, pk):
    get_object_or_404(QueueEntry, pk=pk, user=request.user)  # someone else's entry is a 404
    services.leave_queue(request.user, pk)
    return Response(status=status.HTTP_204_NO_CONTENT)


# --- The librarian's desk ---------------------------------------------------


class ActiveLoans(generics.ListAPIView):
    permission_classes = [IsLibrarian]
    serializer_class = LoanSerializer
    queryset = (
        Loan.objects.filter(returned_on__isnull=True)
        .select_related("book", "user")
        .order_by("due_on")
    )


@api_view(["POST"])
@permission_classes([IsLibrarian])
def return_loan(request, pk):
    get_object_or_404(Loan, pk=pk)
    loan, no = _obey(services.return_loan, pk)
    return no or Response(LoanSerializer(loan).data)


# --- Admin dashboard --------------------------------------------------------

DASHBOARD_DAYS = 14


@api_view(["GET"])
@permission_classes([IsAdmin])
def dashboard(request):
    today = timezone.localdate()
    first_day = today - timedelta(days=DASHBOARD_DAYS - 1)
    active = Loan.objects.filter(returned_on__isnull=True)
    per_day = dict(
        Loan.objects.filter(borrowed_on__gte=first_day)
        .order_by()
        .values_list("borrowed_on")
        .annotate(n=Count("id"))
    )
    days = [first_day + timedelta(days=i) for i in range(DASHBOARD_DAYS)]
    return Response(
        {
            "copies": Book.objects.aggregate(n=Sum("total_copies"))["n"] or 0,
            "on_loan": active.count(),
            "overdue": active.filter(due_on__lt=today).count(),
            "waiting": QueueEntry.objects.filter(status="waiting").count(),
            "fees_paise": Loan.objects.aggregate(n=Sum("fee_paise"))["n"] or 0,
            "loans_per_day": [{"day": d, "loans": per_day.get(d, 0)} for d in days],
            "most_borrowed": list(
                Book.objects.annotate(times=Count("loans"))
                .filter(times__gt=0)
                .order_by("-times", "title")
                .values("id", "title", "times")[:6]
            ),
        }
    )


# --- Free ebooks ------------------------------------------------------------


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def free_ebooks(request):
    return Response(ebooks.search(request.query_params.get("search", "")))


free_ebooks.cls.throttle_scope = "ebooks"
