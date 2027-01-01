# Viva eLib

A library website where people borrow books, wait their turn in a fair queue and read free ebooks.

![The home page: a shelf where every spine is a real book in the database](docs/home.webp)

## What it does

| Who | Can do |
| --- | --- |
| Visitor | Search the books, read free ebooks from Project Gutenberg |
| Member | Borrow up to 3 books, join a queue, see due dates and late fees |
| Librarian | Take books back, add books and copies |
| Admin | See the dashboard, decide who works at the desk |

| The story on the home page | Books |
| --- | --- |
| ![A book opens as you scroll and its date slip fills up](docs/story.webp) | ![Book covers with how many copies are free](docs/books.webp) |
| **My books** | **The desk** |
| ![Due-date slips for borrowed books](docs/my-books.webp) | ![Books out now, with late fees](docs/desk.webp) |

![The admin dashboard: loans in the last 14 days and the most borrowed books](docs/dashboard.webp)

## How it is built

- **Website:** React 19, React Router and Vite. Plain CSS, no UI kit.
- **Server:** Python, Django REST Framework, JWT sign-in.
- **Database:** MySQL.

```mermaid
erDiagram
    USER ||--o{ LOAN : borrows
    USER ||--o{ QUEUE_ENTRY : "waits in"
    BOOK ||--o{ LOAN : "is lent as"
    BOOK ||--o{ QUEUE_ENTRY : "has waiting"
    USER { string role "member, librarian or admin" }
    BOOK { int total_copies }
    LOAN { date due_on
           date returned_on "empty while it is out"
           int fee_paise }
    QUEUE_ENTRY { string status "waiting, ready, done or left"
                  date hold_until }
```

### Three decisions worth knowing

1. **Two people cannot borrow the same last copy.** `services.py` locks the book's row with `select_for_update()` before it counts free copies, so the second request waits and then sees none are left.
2. **The queue cannot be jumped.** When a copy comes back it is kept aside for the first person waiting for 2 days, and they get an email. If they do not collect it, it moves to the next person.
3. **Money is a whole number of paise.** Late fees are ₹2 a day, stored as 200, so there are no rounding errors.

All the library's rules are in [`backend/library/services.py`](backend/library/services.py). Views only check who is asking and pass the work on.

## Run it on your computer

You need Python 3.11, Node 22 and MySQL 8.

**1. Make the database.** In the MySQL command line, with a password of your own:

```sql
CREATE DATABASE viva_elib CHARACTER SET utf8mb4;
CREATE USER 'viva'@'localhost' IDENTIFIED BY 'your-password';
GRANT ALL ON viva_elib.* TO 'viva'@'localhost';
GRANT ALL ON test_viva_elib.* TO 'viva'@'localhost';
```

**2. Start the server.** In PowerShell:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
```

Open `.env`, set `SECRET_KEY` to any long random text and `DB_PASSWORD` to your password. Then:

```powershell
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo
.venv\Scripts\python manage.py runserver
```

`seed_demo` prints the sample usernames and their password.

**3. Start the website.** In a second PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

No MySQL on this computer? Set `DB_ENGINE=sqlite` in `.env` to try it with a simple file instead.

## Tests

```powershell
cd backend
.venv\Scripts\python manage.py test
```

23 tests cover borrowing, the queue, late fees, emails, roles and what happens when Project Gutenberg is down.

## Emails

With `EMAIL_HOST` empty, emails are printed in the server window. Fill in the mail settings in `.env` to send them for real. Run `manage.py send_due_reminders` once a day to remind readers about due and overdue books.

## About this version

This is a January 2027 rebuild of a library project I first made in 2025. I built it with Claude Code.

Not done yet: it is not hosted anywhere, and there is no online payment for late fees.

Ebooks come from [Project Gutenberg](https://www.gutenberg.org) through the [Gutendex](https://gutendex.com) API, which needs no key. Older books are free of copyright in the United States; check the rules in your own country.
