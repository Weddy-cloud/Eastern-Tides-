"""Render the seed course notes (a small Markdown subset) to text-based PDFs.

Supported: `#`/`##`/`###` headings, paragraphs, `-` and `1.` lists, ``` fenced code,
`>` callouts, `|` pipe tables, `---` page breaks, and inline **bold** and `code`.
The PDFs have selectable text, so they go through the normal ingestion pipeline.
"""

import re

from fpdf import FPDF

_REPLACEMENTS = {
    "—": " - ",
    "–": "-",
    "‘": "'",
    "’": "'",
    "“": '"',
    "”": '"',
    "…": "...",
    "→": "->",
    "←": "<-",
    "↔": "<->",
    "≤": "<=",
    "≥": ">=",
    " ": " ",
    "•": "-",
    "✓": "[x]",
}

_INLINE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")
_NUMBERED = re.compile(r"^(\d+)\.\s+(.*)")

INK = (28, 33, 36)
MUTED = (100, 108, 112)
TIDE = (14, 77, 74)
CODE_BG = (243, 241, 235)


def _latin1(text: str) -> str:
    for src, dst in _REPLACEMENTS.items():
        text = text.replace(src, dst)
    # Core PDF fonts are Latin-1 only.
    return text.encode("latin-1", "replace").decode("latin-1")


class _NotesPdf(FPDF):
    def __init__(self, header_text: str):
        super().__init__(format="A4")
        self.header_text = _latin1(header_text)
        self.set_margins(22, 20, 22)
        self.set_auto_page_break(True, margin=20)

    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("Helvetica", "", 8)
        self.set_text_color(*MUTED)
        self.cell(0, 6, self.header_text, new_x="LMARGIN", new_y="NEXT")
        self.ln(4)

    def footer(self):
        self.set_y(-14)
        self.set_font("Helvetica", "", 8)
        self.set_text_color(*MUTED)
        self.cell(0, 6, f"Page {self.page_no()}/{{nb}}", align="R")


def _write_segment(pdf: FPDF, text: str, line_h: float) -> None:
    # fpdf splits a word that doesn't fit mid-character when it starts a segment;
    # move to the next line instead so words (and extracted text) stay intact.
    first_word = text.split(" ", 1)[0]
    if first_word and pdf.get_x() > pdf.l_margin + 0.5:
        remaining = pdf.w - pdf.r_margin - pdf.get_x()
        if pdf.get_string_width(first_word) > remaining:
            pdf.ln(line_h)
    pdf.write(line_h, text)


def _write_inline(pdf: FPDF, text: str, size: float, line_h: float, base_style: str = "") -> None:
    for part in _INLINE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            pdf.set_font("Helvetica", "B", size)
            _write_segment(pdf, _latin1(part[2:-2]), line_h)
        elif part.startswith("`") and part.endswith("`"):
            pdf.set_font("Courier", "", size - 0.5)
            _write_segment(pdf, _latin1(part[1:-1]), line_h)
        else:
            pdf.set_font("Helvetica", base_style, size)
            _write_segment(pdf, _latin1(part), line_h)
    pdf.ln(line_h)


def _list_item(pdf: FPDF, marker: str, text: str, indent: float = 6) -> None:
    left = pdf.l_margin
    pdf.set_font("Helvetica", "", 10.5)
    pdf.set_text_color(*INK)
    pdf.set_x(left + 1)
    pdf.cell(indent, 5.4, marker)
    pdf.set_left_margin(left + indent + 1)
    _write_inline(pdf, text, 10.5, 5.4)
    pdf.set_left_margin(left)
    pdf.ln(0.8)


def _table(pdf: FPDF, rows: list[str]) -> None:
    """Render a pipe table as one labelled entry per row.

    Grid tables with wrapped cells extract as interleaved text, which ruins retrieval,
    so each row becomes "**First cell**: Header: value; Header: value".
    """
    parsed = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
    parsed = [r for r in parsed if not all(set(c) <= set("-: ") for c in r)]
    if len(parsed) < 2:
        return
    headers, body = parsed[0], parsed[1:]
    for row in body:
        first, rest = row[0], row[1:]
        if len(headers) == 2:
            text = f"**{_plain(first)}**: {rest[0] if rest else ''}"
        else:
            pairs = [f"{_plain(h)}: {v}" for h, v in zip(headers[1:], rest) if v]
            text = f"**{_plain(first)}**. " + "; ".join(pairs) + "."
        _list_item(pdf, "-", text)
    pdf.ln(1.6)


def _plain(cell: str) -> str:
    return cell.replace("**", "").strip()


def render_markdown_pdf(markdown: str, *, header_text: str, subtitle: str = "") -> bytes:
    pdf = _NotesPdf(header_text)
    pdf.alias_nb_pages()
    pdf.add_page()

    lines = markdown.strip("\n").splitlines()
    i = 0
    paragraph: list[str] = []

    def flush_paragraph():
        if paragraph:
            pdf.set_text_color(*INK)
            _write_inline(pdf, " ".join(s.strip() for s in paragraph), 10.5, 5.4)
            pdf.ln(2.4)
            paragraph.clear()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith("```"):
            flush_paragraph()
            code: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i].rstrip())
                i += 1
            pdf.set_font("Courier", "", 9)
            pdf.set_text_color(*INK)
            pdf.set_fill_color(*CODE_BG)
            pdf.multi_cell(0, 4.6, _latin1("\n".join(code)), fill=True, padding=(2.5, 3, 2.5, 3), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(3)
        elif not stripped:
            flush_paragraph()
        elif stripped == "---":
            flush_paragraph()
            pdf.add_page()
        elif stripped.startswith("|"):
            flush_paragraph()
            rows = [stripped]
            while i + 1 < len(lines) and lines[i + 1].strip().startswith("|"):
                i += 1
                rows.append(lines[i].strip())
            _table(pdf, rows)
        elif stripped.startswith("# "):
            flush_paragraph()
            pdf.set_font("Helvetica", "B", 20)
            pdf.set_text_color(*TIDE)
            pdf.multi_cell(0, 9, _latin1(stripped[2:]), new_x="LMARGIN", new_y="NEXT")
            if subtitle:
                pdf.set_font("Helvetica", "", 10)
                pdf.set_text_color(*MUTED)
                pdf.multi_cell(0, 5.5, _latin1(subtitle), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(5)
        elif stripped.startswith("## "):
            flush_paragraph()
            pdf.ln(2)
            pdf.set_font("Helvetica", "B", 14)
            pdf.set_text_color(*TIDE)
            pdf.multi_cell(0, 7, _latin1(stripped[3:]), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1.5)
        elif stripped.startswith("### "):
            flush_paragraph()
            pdf.ln(1)
            pdf.set_font("Helvetica", "B", 11.5)
            pdf.set_text_color(*INK)
            pdf.multi_cell(0, 6, _latin1(stripped[4:]), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(0.5)
        elif stripped.startswith(("- ", "* ")):
            flush_paragraph()
            _list_item(pdf, "-", stripped[2:])
            if i + 1 < len(lines) and not lines[i + 1].strip():
                pdf.ln(1.6)
        elif _NUMBERED.match(stripped):
            flush_paragraph()
            num, text = _NUMBERED.match(stripped).groups()
            _list_item(pdf, f"{num}.", text, indent=7)
            if i + 1 < len(lines) and not lines[i + 1].strip():
                pdf.ln(1.6)
        elif stripped.startswith("> "):
            flush_paragraph()
            quote = [stripped[2:]]
            while i + 1 < len(lines) and lines[i + 1].strip().startswith("> "):
                i += 1
                quote.append(lines[i].strip()[2:])
            left = pdf.l_margin
            y0 = pdf.get_y()
            pdf.set_left_margin(left + 5)
            pdf.set_x(left + 5)
            pdf.set_text_color(*INK)
            _write_inline(pdf, " ".join(quote), 10, 5.2, base_style="I")
            pdf.set_draw_color(*TIDE)
            pdf.set_line_width(0.6)
            if pdf.get_y() > y0:
                pdf.line(left + 1.5, y0, left + 1.5, pdf.get_y())
            pdf.set_left_margin(left)
            pdf.ln(3)
        else:
            paragraph.append(stripped)
        i += 1

    flush_paragraph()
    return bytes(pdf.output())
