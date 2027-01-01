"""Turns a plain text file from Project Gutenberg into chapters and paragraphs for the reader."""

import re

_ROMAN = r"(?=[IVXLC]+\b)(?:C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})"
_NUMERAL = rf"(?:{_ROMAN}|[1-9]\d{{0,2}})"
_WORDS = (
    r"(chapter|stave|letter|book|part|volume|adventure|act|prologue|epilogue|preface"
    r"|introduction|etymology|conclusion|(first|second|third|fourth|fifth) act)"
)
# "CHAPTER I. Down the Rabbit-Hole", "Letter 1", "PREFACE"
_NAMED = re.compile(rf"^{_WORDS}\b(\s+(the\s+)?\w+)?([.:\s—-].*)?$", re.IGNORECASE)
_NUMBER = re.compile(rf"^{_NUMERAL}\.?$")  # a number on its own line
_NUMBER_AND_TITLE = re.compile(rf"^{_NUMERAL}\.\s+(.+)$")  # "VII. THE BLUE CARBUNCLE"
_LEAD = re.compile(rf"^((?:{_WORDS}\s+)?(?:{_NUMERAL}|one|two|three|four|five|six)\b)[.:\s—-]*", re.IGNORECASE)
_NOT_CHAPTERS = {"illustrations", "table of contents", "index of the first lines", "the end", "finis"}

_SMALL = {"a", "an", "the", "of", "in", "on", "and", "to", "for", "with", "from", "at", "by", "is"}
MAX_TITLE = 90
SMALLEST_CHAPTER = 25  # words. Anything shorter is a line from a contents page.
REAL_CHAPTER = 300
HUGE_CHAPTER = 20_000  # a "chapter" this long means the real headings were missed
PART_WORDS = 2500  # the size of each part when a book has no chapter headings at all
VERSE_WIDTH = 56  # ordinary paragraphs in these files are about 70 letters wide


def parse(text):
    """-> [{"title": str, "paragraphs": [str], "words": int}]"""
    blocks = [b for b in re.split(r"\n\s*\n", _without_licence(text)) if b.strip()]
    chapters = _split(blocks, _heading)
    if not chapters:
        chapters = [{"title": "", "paragraphs": []}]
    if len(chapters) < 3 or _longest(chapters) > HUGE_CHAPTER:
        by_capitals = _split(blocks, _capitals)
        chapters = by_capitals if len(by_capitals) >= 5 else chapters
    if len(chapters) < 3 or _longest(chapters) > HUGE_CHAPTER:
        chapters = _equal_parts(blocks)
    return [{**c, "words": _words(c["paragraphs"])} for c in chapters]


def _longest(chapters):
    return max(_words(c["paragraphs"]) for c in chapters)


def _without_licence(text):
    text = text.replace("\r\n", "\n").replace("\ufeff", "")
    start = re.search(r"\*\*\* ?START OF.*?\*\*\*", text, re.DOTALL)
    end = re.search(r"\*\*\* ?END OF", text)
    text = text[start.end() if start else 0 : end.start() if end else len(text)]
    return re.sub(r"\[(Illustration|Picture)[^\]]*\]|^[ *]+$", "", text, flags=re.MULTILINE)


def _heading(block):
    lines = [line.strip() for line in block.strip().split("\n")]
    joined = " ".join(lines).strip("_ ")
    if len(lines) > 3 or len(joined) > MAX_TITLE:
        return None
    if _NUMBER.match(joined):
        return joined
    if numbered := _NUMBER_AND_TITLE.match(joined):
        return joined if len(lines) == 1 and _looks_like_a_title(numbered[1]) else None
    if _NAMED.match(joined) and not joined.endswith((",", ";", "?")):
        # "Part of him wanted to go." starts like a heading but reads like a sentence.
        return None if joined.endswith(".") and len(joined) > 30 and not joined.isupper() else joined
    return None


def _looks_like_a_title(text):
    """Most words start with a capital, and it does not end like a sentence."""
    words = [w for w in text.split() if len(w) > 3] or text.split()
    return sum(w[0].isupper() for w in words) >= 0.7 * len(words) and text[-1] not in ".,;"


def _capitals(block):
    line = block.strip().strip("_")
    is_title = line.isupper() and 3 < len(line) <= MAX_TITLE and line[0].isalpha() and not line.startswith(("FOOTNOTE", "GRAPHIC"))
    return line if is_title and "\n" not in line else None


def _split(blocks, heading_of):
    chapters = [{"title": "Opening pages", "paragraphs": []}]
    for block in blocks:
        title, current = heading_of(block), chapters[-1]
        if title:
            # "ADVENTURE I. A SCANDAL IN BOHEMIA" and then "I." are one heading, not two.
            if _NUMBER.match(title) and not current["paragraphs"] and not _NUMBER.match(current["title"]):
                current["title"] = f"{current['title'].rstrip('., ')}, {title.strip('.')}"
            else:
                chapters.append({"title": title, "paragraphs": []})
        elif _is_subtitle(block, current):
            current["title"] = f"{current['title'].rstrip('.')}. {_clean(block)}"
        else:
            current["paragraphs"].append(_clean(block))
    kept = [
        {**c, "title": _tidy_title(c["title"])}
        for c in chapters
        if _words(c["paragraphs"]) >= SMALLEST_CHAPTER and not _is_list(c["title"])
    ]
    return _fold_contents_page(kept)


def _fold_contents_page(chapters):
    """Short bits before the first real chapter are the title and contents pages. Keep them together."""
    real = [i for i, c in enumerate(chapters) if _words(c["paragraphs"]) >= REAL_CHAPTER]
    if len(real) < 3 or real[0] < 2:
        return chapters
    front = [p for c in chapters[: real[0]] for p in c["paragraphs"]]
    return [{"title": "Opening pages", "paragraphs": front}, *chapters[real[0] :]]


def _is_list(title):
    """A contents page is for paper. The reader builds its own."""
    return title.lower().startswith("contents") or title.lower().strip(".:") in _NOT_CHAPTERS


def _is_subtitle(block, chapter):
    """The name of a chapter is often on its own line under the number."""
    line = block.strip()
    return (
        not chapter["paragraphs"]
        and chapter["title"] != "Opening pages"
        and len(chapter["title"]) <= 16
        and "\n" not in line
        and len(line) <= 70
        and not line.endswith((".", ",", "!", "?", "”", '"', ":", ";"))
    )


def _equal_parts(blocks):
    parts, current = [], []
    for block in blocks:
        current.append(_clean(block))
        if _words(current) >= PART_WORDS:
            parts.append(current)
            current = []
    if current:
        parts.append(current)
    return [{"title": f"Part {n}", "paragraphs": p} for n, p in enumerate(parts, 1)]


def _clean(block):
    lines = [" ".join(line.split()) for line in block.strip("\n").split("\n")]
    lines = [line for line in lines if line]
    is_verse = len(lines) > 1 and max(map(len, lines)) < VERSE_WIDTH
    return ("\n" if is_verse else " ").join(lines).replace("_", "").replace("--", "—")


def _tidy_title(title):
    title = re.sub(r"\s*-{3,}.*$", "", title).replace("_", "").replace("--", "—").strip(" .")
    if _NUMBER.match(title):
        return f"Chapter {title}"
    lead = _LEAD.match(title)
    if not lead or lead.end() == len(title):
        return _calm(title)
    return f"{_calm(lead[1])}. {_calm(title[lead.end():])}"


def _calm(text):
    """'THE RED-HEADED LEAGUE' -> 'The Red-Headed League'. Mixed-case titles are left alone."""
    letters = [c for c in text if c.isalpha()]
    if sum(c.isupper() for c in letters) < 0.6 * len(letters) or len(letters) < 2:
        return text

    def one(match):
        word = match[0]
        if text[match.start() - 1 : match.start()].isdigit():  # the "th" in 16th
            return word.lower()
        if re.fullmatch(_ROMAN, word) and (word != "I" or len(text) < 14):
            return word
        small = match.start() and word.lower() in _SMALL and text[match.start() - 2] not in ".:"
        return word.lower() if small else word[0].upper() + word[1:].lower()

    return re.sub(r"[^\W\d_]+(?:['’][^\W\d_]+)?", one, text)


def _words(paragraphs):
    return sum(len(p.split()) for p in paragraphs)
