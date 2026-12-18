"""Optional Ollama integration; it only receives caller-authorized context."""

from __future__ import annotations

import httpx
from urllib.parse import urlparse


async def answer(question: str, authorized_context: dict, base_url: str, model: str) -> dict:
    parsed_url = urlparse(base_url)
    if parsed_url.scheme != "http" or parsed_url.hostname not in {"localhost", "127.0.0.1", "::1"}:
        return {
            "status": "unavailable",
            "answer": None,
            "message": "Ollama must be configured on this machine's loopback interface.",
        }
    prompt = (
        "You are a property-management assistant. Answer only from the provided context. "
        "If the answer is not present, say you do not have that information. "
        "Do not give legal advice or claim that a visual comparison proves damage.\n\n"
        f"Authorized property context:\n{authorized_context}\n\nQuestion: {question}"
    )
    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            response = await client.post(
                f"{base_url.rstrip('/')}/api/generate",
                json={"model": model, "prompt": prompt, "stream": False},
            )
            response.raise_for_status()
            payload = response.json()
        answer_text = payload.get("response")
        if not isinstance(answer_text, str) or not answer_text.strip():
            return {"status": "unavailable", "answer": None, "message": "Ollama returned no answer"}
        return {"status": "available", "answer": answer_text.strip(), "model": model}
    except (httpx.HTTPError, ValueError):
        return {
            "status": "unavailable",
            "answer": None,
            "message": "Local Ollama service is not running or could not complete the request.",
        }
