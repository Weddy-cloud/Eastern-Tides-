import io
import re
from dataclasses import dataclass

import pdfplumber

PDF_MAGIC = b"%PDF-"


@dataclass
class PageText:
    page_number: int
    text: str


class PdfError(ValueError):
    pass


def looks_like_pdf(data: bytes) -> bool:
    # The header may be preceded by a few junk bytes in real-world files.
    return PDF_MAGIC in data[:1024]


def _clean(text: str) -> str:
    text = text.replace("\x00", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages(pdf_bytes: bytes, max_pages: int | None = None) -> tuple[list[PageText], int]:
    """Return (pages with text, total page count). Blocking: call via asyncio.to_thread."""
    pages: list[PageText] = []
    try:
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            total = len(pdf.pages)
            if max_pages and total > max_pages:
                raise PdfError(f"PDF has {total} pages; the limit is {max_pages}")
            for i, page in enumerate(pdf.pages, start=1):
                text = _clean(page.extract_text() or "")
                if text:
                    pages.append(PageText(page_number=i, text=text))
                page.flush_cache()
    except PdfError:
        raise
    except Exception as e:
        raise PdfError(f"Could not read this PDF ({type(e).__name__}). It may be corrupted or encrypted.")
    return pages, total
