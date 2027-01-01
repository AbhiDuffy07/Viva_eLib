from django.urls import path, re_path

from . import reading_views as reading
from . import views

urlpatterns = [
    path("auth/register", views.Register.as_view()),
    path("auth/login", views.Login.as_view()),
    path("auth/me", views.me),
    # Libraries and cards
    path("libraries", views.Libraries.as_view()),
    path("libraries/<int:pk>", views.OneLibrary.as_view()),
    path("libraries/<int:pk>/join", views.join_library),
    path("my-cards", views.my_cards),
    # Printed books
    path("books", views.Books.as_view()),
    path("books/import", views.import_books),
    path("books/<int:pk>", views.OneBook.as_view()),
    path("books/<int:pk>/borrow", views.borrow),
    path("books/<int:pk>/queue", views.join_queue),
    path("genres", views.genres),
    path("my-books", views.my_books),
    path("queue/<int:pk>", views.leave_queue),
    path("loans", views.ActiveLoans.as_view()),
    path("loans/<int:pk>/return", views.return_loan),
    path("users", views.Users.as_view()),
    path("users/<int:pk>", views.change_role),
    path("dashboard", views.dashboard),
    # Reading and listening
    path("ebooks", reading.SearchEbooks.as_view()),
    path("ebooks/shelves", reading.Shelves.as_view()),
    path("ebooks/<int:number>", reading.OneEbook.as_view()),
    path("ebooks/<int:number>/chapters/<int:part>", reading.Chapter.as_view()),
    path("ebooks/<int:number>/recordings", reading.RecordingsOf.as_view()),
    path("ebooks/<int:number>/marks", reading.MarksInBook.as_view()),
    path("marks/<int:pk>", reading.OneMark.as_view()),
    path("audiobooks", reading.SearchAudiobooks.as_view()),
    path("audiobooks/<int:number>", reading.OneAudiobook.as_view()),
    path("my-shelf", reading.MyShelf.as_view()),
    re_path(r"^places/(?P<kind>read|listen)/(?P<number>\d{1,9})$", reading.SavePlace.as_view()),
]
