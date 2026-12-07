import asyncio

import pytest
from fastapi import HTTPException

from app.core.rate_limit import SlidingWindowLimiter
from app.services.chunking_service import chunk_text
from app.services.faq_service import cosine
from app.services.pdf_service import looks_like_pdf
from app.services.rag_service import NO_ANSWER, Citation, RetrievalResult, cited_indices, finalize, group_sources
from app.services.study_service import _validate_question
from app.utils.helpers import normalize_question, safe_regex, sanitize_filename, serialize_doc, to_object_id


def test_chunk_text_splits_text_without_paragraph_breaks():
    text = " ".join(f"Sentence number {i} talks about stacks." for i in range(400))
    chunks = chunk_text(text, chunk_size=500, overlap=50)
    assert len(chunks) > 10
    assert all(len(c) <= 500 for c in chunks)


def test_chunk_text_short_and_empty():
    assert chunk_text("hello", 100, 10) == ["hello"]
    assert chunk_text("   ", 100, 10) == []


def test_chunk_text_handles_giant_word():
    chunks = chunk_text("x" * 5000, chunk_size=1000, overlap=100)
    assert all(len(c) <= 1000 for c in chunks)
    assert "".join(chunks).count("x") >= 5000


def test_to_object_id_rejects_garbage_with_400():
    with pytest.raises(HTTPException) as exc:
        to_object_id("not-an-id")
    assert exc.value.status_code == 400


def test_safe_regex_escapes_metacharacters():
    assert safe_regex("C++ (a|b)*") == r"C\+\+\ \(a\|b\)\*"


def test_sanitize_filename_strips_paths_and_unsafe_chars():
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("Lecture <1>.pdf") == "Lecture _1_.pdf"
    assert sanitize_filename("") == "material.pdf"


def test_serialize_doc_converts_nested_object_ids():
    from bson import ObjectId

    oid = ObjectId()
    out = serialize_doc({"_id": oid, "items": [oid], "nested": {"ref": oid}})
    assert out == {"id": str(oid), "items": [str(oid)], "nested": {"ref": str(oid)}}


def test_normalize_question():
    assert normalize_question("  What is a STACK?? ") == "what is a stack"


def test_pdf_magic_detection():
    assert looks_like_pdf(b"%PDF-1.7\n...")
    assert not looks_like_pdf(b"PK\x03\x04 zip file")


def test_cosine():
    assert cosine([1, 0], [1, 0]) == pytest.approx(1.0)
    assert cosine([1, 0], [0, 1]) == pytest.approx(0.0)
    assert cosine([0, 0], [1, 1]) == 0.0


def _cit(i, mid="m1", page=1):
    return Citation(i, mid, "Lecture", "l.pdf", "https://x/l.pdf", page, "text", 0.8)


def test_cited_indices_ignores_out_of_range():
    assert cited_indices("A [1] and B [3] and C [9]", 3) == {1, 3}


def test_group_sources_only_cited():
    cits = [_cit(1, "m1", 2), _cit(2, "m1", 5), _cit(3, "m2", 1)]
    grouped = group_sources(cits, {1, 2})
    assert grouped == [
        {"material_id": "m1", "material_title": "Lecture", "file_name": "l.pdf", "file_url": "https://x/l.pdf", "pages": [2, 5]}
    ]


def test_finalize_detects_no_answer():
    result = finalize(NO_ANSWER, RetrievalResult(citations=[_cit(1)]))
    assert result["no_results"] is True
    assert result["sources"] == []


def test_finalize_with_citations():
    result = finalize("Stacks are LIFO [1].", RetrievalResult(citations=[_cit(1), _cit(2, "m2")]))
    assert result["no_results"] is False
    assert [s["material_id"] for s in result["sources"]] == ["m1"]
    assert len(result["citations"]) == 2


def test_validate_quiz_question():
    good = {"question": "Q?", "options": ["a", "b", "c", "d"], "answer_index": 2, "explanation": "e", "page": 3}
    assert _validate_question(good, {3})["page"] == 3
    assert _validate_question({**good, "page": 99}, {3})["page"] is None
    assert _validate_question({**good, "options": ["a", "a", "b", "c"]}, {3}) is None
    assert _validate_question({**good, "answer_index": 7}, {3}) is None


def test_rate_limiter_blocks_after_limit():
    limiter = SlidingWindowLimiter()

    async def go():
        results = [await limiter.hit("k", 3, 60) for _ in range(4)]
        return results

    results = asyncio.run(go())
    assert results[:3] == [0, 0, 0]
    assert results[3] > 0
