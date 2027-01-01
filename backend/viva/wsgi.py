import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "viva.settings")
application = get_wsgi_application()

from library import catalogue  # noqa: E402 -- Django has to start first

catalogue.get(0)  # read the big book list now, so the first visitor does not wait for it
