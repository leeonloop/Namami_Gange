"""RAG retrieval: chunking with overlap + hybrid TF-IDF / keyword search.

Pipeline: knowledge/*.md -> chunks (~600 chars, 120 char overlap, heading
aware) -> TF-IDF vectors (pure python/numpy, no vector DB) -> cosine
similarity blended with exact keyword overlap (hybrid) -> top-k chunks
with citations. This is the 'R' in RAG; app/llm.py does the 'G'.
"""
import math
import os
import re
from collections import Counter

import numpy as np

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KNOWLEDGE_DIR = os.path.join(BASE, "knowledge")

STOPWORDS = set("the a an and or of to in is are for on with as by at from this that it be can".split())


def tokenize(text):
    return [t for t in re.findall(r"[a-z0-9]+", text.lower())
            if t not in STOPWORDS and len(t) > 2]


def chunk_document(text, source, chunk_size=600, overlap=120):
    """Split markdown into overlapping chunks, tracking the current heading."""
    chunks, heading, buf = [], "Introduction", ""
    # normalise: put headings on their own block even without blank lines
    text = re.sub(r"\n(#{1,3} )", r"\n\n\1", text)
    for block in re.split(r"\n\s*\n", text):
        block = block.strip()
        if not block:
            continue
        if block.startswith("#"):
            heading = block.split("\n")[0].lstrip("#").strip()
            block = "\n".join(block.split("\n")[1:]).strip()
            if not block:
                continue
        buf = f"{buf}\n{block}".strip() if buf else block
        while len(buf) >= chunk_size:
            chunks.append({"source": source, "heading": heading, "text": buf[:chunk_size]})
            buf = buf[chunk_size - overlap:]
    if len(buf) > 60:
        chunks.append({"source": source, "heading": heading, "text": buf})
    return chunks


class RagIndex:
    def __init__(self, knowledge_dir=KNOWLEDGE_DIR):
        self.chunks = []
        for fname in sorted(os.listdir(knowledge_dir)):
            if fname.endswith((".md", ".txt")) and fname != "EVAL_QUESTIONS.md":
                with open(os.path.join(knowledge_dir, fname), encoding="utf-8") as f:
                    self.chunks += chunk_document(f.read(), fname)
        self._build_tfidf()

    def _build_tfidf(self):
        docs = [tokenize(c["heading"] + " " + c["text"]) for c in self.chunks]
        self.vocab = {}
        for doc in docs:
            for tok in set(doc):
                self.vocab.setdefault(tok, len(self.vocab))
        n, v = len(docs), len(self.vocab)
        df = np.zeros(v)
        for doc in docs:
            for tok in set(doc):
                df[self.vocab[tok]] += 1
        self.idf = np.log((1 + n) / (1 + df)) + 1.0
        self.matrix = np.zeros((n, v))
        for i, doc in enumerate(docs):
            for tok, cnt in Counter(doc).items():
                self.matrix[i, self.vocab[tok]] = (1 + math.log(cnt)) * self.idf[self.vocab[tok]]
        norms = np.linalg.norm(self.matrix, axis=1, keepdims=True)
        self.matrix = self.matrix / np.maximum(norms, 1e-9)
        self.doc_tokens = [set(d) for d in docs]

    def search(self, query, top_k=4):
        q_tokens = tokenize(query)
        if not q_tokens:
            return []
        qvec = np.zeros(len(self.vocab))
        for tok, cnt in Counter(q_tokens).items():
            if tok in self.vocab:
                qvec[self.vocab[tok]] = (1 + math.log(cnt)) * self.idf[self.vocab[tok]]
        norm = np.linalg.norm(qvec)
        if norm == 0:
            return []
        cosine = self.matrix @ (qvec / norm)
        qset = set(q_tokens)
        # hybrid: 75% TF-IDF cosine + 25% exact keyword overlap (helps names/numbers)
        keyword = np.array([len(qset & toks) / max(1, len(qset)) for toks in self.doc_tokens])
        scores = 0.75 * cosine + 0.25 * keyword
        order = np.argsort(scores)[::-1][:top_k]
        return [{"source": self.chunks[i]["source"], "heading": self.chunks[i]["heading"],
                 "text": self.chunks[i]["text"], "score": round(float(scores[i]), 4)}
                for i in order if scores[i] > 0.02]


_index = None


def get_index():
    global _index
    if _index is None:
        _index = RagIndex()
    return _index
