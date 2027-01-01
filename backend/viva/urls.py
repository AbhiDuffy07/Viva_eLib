from django.conf import settings
from django.http import FileResponse, Http404
from django.urls import include, path, re_path


def website(request):
    """React decides which screen an address like /ebooks/11 shows, so send it the same page."""
    page = settings.WEBSITE / "index.html"
    if not page.is_file():
        raise Http404
    reply = FileResponse(page.open("rb"), content_type="text/html")
    reply["Cache-Control"] = "no-cache"
    return reply


urlpatterns = [
    path("api/", include("library.urls")),
    re_path(r"^(?!api/|assets/).*$", website),
]
