<img src="frontend/public/favicon.svg" width="88" alt="Viva eLib logo: two leaning books that make a V">

# Viva eLib

One app for any library. Join a library online instead of on paper, borrow its printed books, and let the app keep track of them. It also has a separate reading room with free ebooks and audiobooks.

### [Open the live demo](https://viva-elib.onrender.com)

It runs on a free server, so the first page can take about a minute. You can read and listen without an account. To join a library and borrow, create a free account in the demo.

![The home page: a 3D shelf where a book slides out and turns to show its cover](docs/home.webp)

## Two separate halves

**Library: printed books in real buildings**

| Who | Can do |
| --- | --- |
| Member | Join any library and get a card number, borrow up to 3 books from each, join a queue, see due dates and late fees |
| Librarian | Lend by card number, take books back, load the whole book list from an Excel (CSV) file |
| Library admin | See that library's dashboard, choose who works at the desk |
| Library owner | Add a library and become its admin |

**Read and listen: free, no card and no due date**

- **142 complete books are stored in the project**, so they open with no internet. Search is built in and covers all of Project Gutenberg, more than 77,000 books.
- **The reader** turns pages like an e-reader. It has text size, three page colours, three fonts, bookmarks, highlights with notes, a dictionary and read aloud, and it remembers your page.
- **Audiobooks** come from LibriVox, with chapters, speed and a sleep timer. They keep playing while you look around.

| The reader | Ebook shelves |
| --- | --- |
| ![Two pages of Alice's Adventures in Wonderland side by side](docs/reader.webp) | ![Featured ebooks on a turning stand](docs/ebooks.webp) |
| **Night page, with words selected** | **Audiobook player** |
| ![The night colours with the highlight menu open](docs/highlight.webp) | ![Chapter, speed and sleep timer](docs/audiobook.webp) |
| **One library** | **My cards and books** |
| ![One library's printed books with their covers](docs/library.webp) | ![Library cards and due dates](docs/my-books.webp) |
| **The desk** | **The dashboard** |
| ![Lending by card number, and books out now](docs/desk.webp) | ![Loans in the last 14 days and the most borrowed books](docs/dashboard.webp) |

## How it is built

- **Website:** React 19, React Router and Vite. Plain CSS, no UI kit.
- **Server:** Python, Django REST Framework, JWT sign-in.
- **Database:** MySQL.

```mermaid
erDiagram
    LIBRARY ||--o{ BOOK : owns
    LIBRARY ||--o{ MEMBERSHIP : "has members"
    LIBRARY |o--o{ USER : employs
    USER ||--o{ MEMBERSHIP : "holds cards"
    USER ||--o{ LOAN : borrows
    USER ||--o{ QUEUE_ENTRY : "waits in"
    BOOK ||--o{ LOAN : "is lent as"
    BOOK ||--o{ QUEUE_ENTRY : "has waiting"
    USER ||--o{ PLACE : "stopped at"
    USER ||--o{ MARK : highlights
    LOAN { date due_on
           date returned_on "empty while it is out"
           int fee_paise }
    QUEUE_ENTRY { string status "waiting, ready, done or left"
                  date hold_until }
    PLACE { string kind "read or listen"
            int part "chapter"
            float position }
    MARK { string kind "bookmark or highlight"
           string quote
           string note }
```

### Decisions worth knowing

1. **Libraries cannot see each other's data.** Every staff request is filtered by the library that person works at. A librarian who asks for another library's loan gets a 404.
2. **Two people cannot borrow the same last copy.** `services.py` locks the book's row with `select_for_update()` before it counts free copies, so the second request waits and then sees none are left.
3. **The card number is a real barcode.** It is drawn as Code 39, which many library scanners can read.
4. **The queue cannot be jumped.** When a copy comes back it is kept aside for the first person waiting for 2 days, and they get an email. If they do not collect it, it moves to the next person.
5. **Money is a whole number of paise.** Late fees are ₹2 a day, stored as 200, so there are no rounding errors.
6. **Pages are CSS columns.** The reader flows a chapter into columns as tall as the screen and slides sideways. It saves the paragraph, not the page number, so your place survives a new text size or a different phone.
7. **Other sites can fail.** Each outside call has a time limit, and the page says plainly when a service is not answering.

| File | What is in it |
| --- | --- |
| [`services.py`](backend/library/services.py) | Every library rule |
| [`importer.py`](backend/library/importer.py) | Loading a book list from CSV |
| [`booktext.py`](backend/library/booktext.py) | Splitting a plain text book into chapters |
| [`frontend/src/reader`](frontend/src/reader) | The reader: pages, highlights, read aloud |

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

## Putting it online

The `Dockerfile` builds the website and the API into one container. Set `DEMO_PASSWORD` for the sample accounts. The online demo uses SQLite with sample data that is made again on every restart, because a free server keeps no files. For a real library, run it with MySQL.

## Tests

```powershell
cd backend
.venv\Scripts\python manage.py test
```

49 tests cover borrowing, the queue, late fees, emails, roles, keeping libraries apart, loading CSV files, opening all 142 stored books, highlights, and what happens when an outside service is down.

## Emails

With `EMAIL_HOST` empty, emails are printed in the server window. Fill in the mail settings in `.env` to send them for real. Run `manage.py send_due_reminders` once a day to remind readers about due and overdue books.

## About this version

I first made this project in December 2025. This version is from January 2027, and I built it with Claude Code.

Not done yet: there is no online payment for late fees, and the live demo uses SQLite with sample data that resets when the server restarts.

The sample libraries are invented.

## Where the books come from

No API keys are needed. Ebooks come from [Project Gutenberg](https://www.gutenberg.org), with its catalogue from [DataHub](https://github.com/datasets/gutenberg-catalogue) and texts from [GITenberg](https://github.com/GITenberg). Ebook covers come from Project Gutenberg and printed book covers from [Open Library](https://openlibrary.org). Audiobooks are recorded by volunteers at [LibriVox](https://librivox.org). Word meanings come from [dictionaryapi.dev](https://dictionaryapi.dev). Older books are free of copyright in the United States; check the rules in your own country.
