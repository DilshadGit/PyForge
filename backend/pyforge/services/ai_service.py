"""Optional local Ollama / OpenAI-compatible AI traceback explainer."""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.request

from pyforge.schemas import AiExplainRequest, AiExplainResponse


def _build_prompt(req: AiExplainRequest) -> str:
    parts = [
        "Explain this Python error clearly and concisely, and suggest the exact fix:",
        f"\nError / Traceback:\n{req.error_text.strip()}",
    ]
    if req.code_context.strip():
        parts.append(f"\nCode Context:\n```python\n{req.code_context.strip()[:4000]}\n```")
    return "\n".join(parts)


def _call_provider_sync(req: AiExplainRequest) -> AiExplainResponse:
    prompt = _build_prompt(req)
    model = req.model.strip() or ("llama3.2" if req.provider == "ollama" else "gpt-4o-mini")

    try:
        if req.provider == "ollama":
            base = (req.base_url.strip() or "http://127.0.0.1:11434").rstrip("/")
            url = f"{base}/api/generate"
            payload = json.dumps({"model": model, "prompt": prompt, "stream": False}).encode(
                "utf-8"
            )
            request = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=30.0) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return AiExplainResponse(
                ok=True,
                explanation=str(data.get("response") or "").strip(),
                model=model,
            )

        base = (req.base_url.strip() or "https://api.openai.com/v1").rstrip("/")
        url = f"{base}/chat/completions"
        if not req.api_key.strip():
            return AiExplainResponse(
                ok=False,
                model=model,
                error="API key is required for OpenAI-compatible providers.",
            )
        payload = json.dumps(
            {
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
            }
        ).encode("utf-8")
        request = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {req.api_key.strip()}",
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=30.0) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        choices = data.get("choices") or []
        content = choices[0]["message"]["content"] if choices else ""
        return AiExplainResponse(ok=True, explanation=str(content).strip(), model=model)
    except urllib.error.URLError as exc:
        return AiExplainResponse(
            ok=False,
            model=model,
            error=f"Could not reach {req.provider} ({exc.reason})",
        )
    except Exception as exc:
        return AiExplainResponse(ok=False, model=model, error=str(exc))


async def explain_error(req: AiExplainRequest) -> AiExplainResponse:
    return await asyncio.to_thread(_call_provider_sync, req)
