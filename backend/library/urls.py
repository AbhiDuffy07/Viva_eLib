from django.urls import path

from . import views

urlpatterns = [
    path("auth/register", views.Register.as_view()),
    path("auth/login", views.Login.as_view()),
    path("auth/me", views.me),
    path("books", views.Books.as_view()),
    path("books/<int:pk>", views.OneBook.as_view()),
    path("books/<int:pk>/borrow", views.borrow),
    path("books/<int:pk>/queue", views.join_queue),
    path("genres", views.genres),
    path("my-books", views.my_books),
    path("queue/<int:pk>", views.leave_queue),
    path("loans", views.ActiveLoans.as_view()),
    path("loans/<int:pk>/return", views.return_loan),
    path("users", views.Users.as_view()),
    path("users/<int:pk>", views.ChangeRole.as_view()),
    path("dashboard", views.dashboard),
    path("ebooks", views.free_ebooks),
]
