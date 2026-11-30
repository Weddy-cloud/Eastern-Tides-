from dataclasses import dataclass


@dataclass
class ChunkWithMeta:
    text: str
    page_number: int
    chunk_index: int


def chunk_text(text: str, chunk_size: int = 2000, overlap: int = 200) -> list[str]:
    if len(text) <= chunk_size:
        return [text]

    chunks: list[str] = []
    paragraphs = text.split("\n\n")
    current = ""

    for para in paragraphs:
        if len(current) + len(para) + 2 > chunk_size and current:
            chunks.append(current.strip())
            overlap_text = current[-overlap:] if len(current) > overlap else current
            current = overlap_text + "\n\n" + para
        else:
            current = current + "\n\n" + para if current else para

    if current.strip():
        chunks.append(current.strip())

    return chunks


def chunk_pages(
    pages: list,
    chunk_size: int = 2000,
    overlap: int = 200,
) -> list[ChunkWithMeta]:
    all_chunks: list[ChunkWithMeta] = []

    for page in pages:
        text_chunks = chunk_text(page.text, chunk_size, overlap)
        for idx, chunk_text_str in enumerate(text_chunks):
            all_chunks.append(
                ChunkWithMeta(
                    text=chunk_text_str,
                    page_number=page.page_number,
                    chunk_index=idx,
                )
            )

    return all_chunks
