"""Who may do what. Hiding a button in React is not security, so the server checks every time."""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import User

STAFF = (User.Role.LIBRARIAN, User.Role.ADMIN)


class IsLibrarian(BasePermission):
    """Librarians, and admins too."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in STAFF


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == User.Role.ADMIN


class ReadAnyoneWriteLibrarian(IsLibrarian):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or super().has_permission(request, view)
