"""Gives books from before there were many libraries a home, then makes the library required."""

import django.db.models.deletion
from django.db import migrations, models


def move_into_one_library(apps, schema_editor):
    Book, Library = apps.get_model("library", "Book"), apps.get_model("library", "Library")
    User, Membership = apps.get_model("library", "User"), apps.get_model("library", "Membership")
    if not Book.objects.exists():
        return
    home = Library.objects.create(name="Main Library", city="Bengaluru")
    Book.objects.filter(library=None).update(library=home)
    User.objects.filter(role__in=["librarian", "admin"]).update(library=home)
    Membership.objects.bulk_create(Membership(library=home, user=user) for user in User.objects.all())


class Migration(migrations.Migration):
    dependencies = [("library", "0002_libraries_and_reading")]

    operations = [
        migrations.RunPython(move_into_one_library, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="book",
            name="library",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="books",
                to="library.library",
            ),
        ),
    ]
