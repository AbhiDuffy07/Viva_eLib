#!/bin/sh
# Starts the online demo. The free server has no lasting disk, so the sample data is made again each time.
set -e
export DB_ENGINE=sqlite
# A new key on every start also signs everyone out, which is right: their accounts are gone too.
export SECRET_KEY="${SECRET_KEY:-$(python -c 'import secrets; print(secrets.token_urlsafe(50))')}"
python manage.py migrate --no-input
python manage.py seed_demo
exec gunicorn viva.wsgi --bind "0.0.0.0:${PORT:-8000}" --preload --workers 1 --threads 8 --timeout 60
