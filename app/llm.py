"""LLM generation step of RAG.

If OPENAI_API_KEY or GEMINI_API_KEY is set in the environment, the
retrieved context + live station facts are sent to that LLM. With no key,
an extractive fallback composes an answer directly from retrieved chunks,
so the project works fully offline. Keys are never hard-coded.
"""
import json
import os
import re
import urllib.request

from .rag import get_index, tokenize

SYSTEM = ("You are Namami Gange, an assistant for Ganga river water quality. "
          "Answer ONLY from the provided context and station facts. "
          "Cite sources like [source.md]. If context is insufficient, say so.")


def _call_openai(prompt):
    body = json.dumps({
        "model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
        "messages": [{"role": "system", "content": SYSTEM},
                     {"role": "user", "content": prompt}],
        "temperature": 0.2}).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions", data=body,
        headers={"Content-Type": "application/json",
                 "Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)["choices"][0]["message"]["content"]


def _call_gemini(prompt):
    model = os.environ.get("GEMINI_MODEL", "gemini-1.5-flash")
    url = (f"https://generativelanguage.googleapis.com/v1beta/models/{model}"
           f":generateContent?key={os.environ['GEMINI_API_KEY']}")
    body = json.dumps({"contents": [{"parts": [{"text": SYSTEM + "\n\n" + prompt}]}]}).encode()
    req = urllib.request.Request(url, data=body,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.load(resp)
        return data["candidates"][0]["content"]["parts"][0]["text"]


def _extractive_answer(question, chunks, station_facts):
    """Offline fallback: pick the most relevant sentences from top chunks."""
    q = set(tokenize(question))
    sentences = []
    for chunk in chunks:
        for sent in re.split(r"(?<=[.!?])\s+", chunk["text"].replace("\n", " ")):
            sent = sent.strip()
            if len(sent) < 40:
                continue
            overlap = len(q & set(tokenize(sent)))
            sentences.append((overlap, sent, chunk["source"]))
    sentences.sort(key=lambda s: -s[0])
    picked, seen = [], set()
    for overlap, sent, source in sentences:
        if overlap == 0 or sent in seen:
            continue
        seen.add(sent)
        picked.append(f"{sent} [{source}]")
        if len(picked) >= 4:
            break
    parts = []
    if station_facts:
        parts.append(station_facts)
    if picked:
        parts.append(" ".join(picked))
    if not parts:
        parts.append("I could not find relevant information in the knowledge base for that question. "
                     "Try asking about pH, dissolved oxygen, BOD, CPCB standards, pollution sources or treatment.")
    return "\n\n".join(parts)


def chat(question, station_facts=""):
    chunks = get_index().search(question, top_k=4)
    context = "\n\n".join(f"[{c['source']} - {c['heading']}]\n{c['text']}" for c in chunks)
    prompt = (f"Station facts:\n{station_facts or 'none'}\n\n"
              f"Context:\n{context}\n\nQuestion: {question}")
    mode, answer = "extractive-fallback (no API key set)", None
    try:
        if os.environ.get("OPENAI_API_KEY"):
            answer, mode = _call_openai(prompt), "openai"
        elif os.environ.get("GEMINI_API_KEY"):
            answer, mode = _call_gemini(prompt), "gemini"
    except Exception as exc:  # network/key error -> still answer offline
        mode = f"extractive-fallback (LLM call failed: {type(exc).__name__})"
    if answer is None:
        answer = _extractive_answer(question, chunks, station_facts)
    return {"answer": answer, "mode": mode,
            "sources": [{"source": c["source"], "heading": c["heading"],
                         "score": c["score"]} for c in chunks]}
