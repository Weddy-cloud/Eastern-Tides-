import re
from dataclasses import dataclass

_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|\n")


@dataclass
class ChunkWithMeta:
    text: str
    page_number: int
    chunk_index: int


def _split_units(text: str, chunk_size: int) -> list[str]:
    """Break text into units no longer than chunk_size: paragraphs, then sentences, then words."""
    units: list[str] = []
    for para in re.split(r"\n\s*\n", text):
        para = para.strip()
        if not para:
            continue
        if len(para) <= chunk_size:
            units.append(para)
            continue
        for sentence in _SENTENCE_SPLIT.split(para):
            sentence = sentence.strip()
            if not sentence:
                continue
            if len(sentence) <= chunk_size:
                units.append(sentence)
                continue
            buf = ""
            for word in sentence.split():
                if buf and len(buf) + 1 + len(word) > chunk_size:
                    units.append(buf)
                    buf = word
                else:
                    buf = f"{buf} {word}" if buf else word
                while len(buf) > chunk_size:  # pathological "word" (e.g. a URL or base64)
                    units.append(buf[:chunk_size])
                    buf = buf[chunk_size:]
            if buf:
                units.append(buf)
    return units


def _tail(text: str, overlap: int) -> str:
    if overlap <= 0 or len(text) <= overlap:
        return text if overlap > 0 else ""
    cut = text[-overlap:]
    space = cut.find(" ")
    return cut[space + 1 :] if 0 <= space < len(cut) - 1 else cut


def chunk_text(text: str, chunk_size: int = 2000, overlap: int = 200) -> list[str]:
    text = text.strip()
    if not text:
        return []
    if len(text) <= chunk_size:
        return [text]

    overlap = min(overlap, chunk_size // 2)
    chunks: list[str] = []
    current = ""
    for unit in _split_units(text, chunk_size):
        sep = "\n\n" if current else ""
        if current and len(current) + len(sep) + len(unit) > chunk_size:
            chunks.append(current.strip())
            tail = _tail(current, overlap)
            current = f"{tail}\n\n{unit}" if tail and len(tail) + 2 + len(unit) <= chunk_size else unit
        else:
            current = f"{current}{sep}{unit}"
    if current.strip():
        chunks.append(current.strip())
    return chunks


def chunk_pages(pages: list, chunk_size: int = 2000, overlap: int = 200) -> list[ChunkWithMeta]:
    all_chunks: list[ChunkWithMeta] = []
    for page in pages:
        for idx, text in enumerate(chunk_text(page.text, chunk_size, overlap)):
            all_chunks.append(ChunkWithMeta(text=text, page_number=page.page_number, chunk_index=idx))
    return all_chunks
