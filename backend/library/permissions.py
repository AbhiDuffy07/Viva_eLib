"""Who may do what. Hiding a button in React is not security, so the server checks every time.

These classes check the role. The views then only look inside the person's own library, so a
librarian in one library gets a 404 for another library's books and loans.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import User

STAFF = (User.Role.LIBRARIAN, User.Role.ADMIN)


class IsLibrarian(BasePermission):
    """Librarians, and admins too."""

    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.role in STAFF and user.library_id is not None


class IsAdmin(IsLibrarian):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == User.Role.ADMIN


class ReadAnyoneWriteLibrarian(IsLibrarian):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or super().has_permission(request, view)
