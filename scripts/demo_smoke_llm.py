#!/usr/bin/env python3
"""Probe an OpenAI-compatible synthesis API without printing the API key.

Reads LLM_API_KEY, SGLANG_BASE_URL, and LLM_MODEL from the environment, then
from secrets.env, .env.local, and .env. A variable already set in the
environment wins. secrets.env overrides the other files, so a local
LM Studio model id does not replace the Token Factory settings. A missing
variable exits 2. A failed probe exits 1.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


def _parse_env_value(value: str) -> str:
    value = value.strip()
    if not value:
        return ""
    if value[0] in {"'", '"'}:
        quote = value[0]
        end = value.find(quote, 1)
        if end != -1:
            return value[1:end]
        return value.strip(quote)
    if " #" in value:
        value = value.split(" #", 1)[0]
    return value.strip()


def _load_env_file(path: Path, *, override: bool = False) -> None:
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, _, value = stripped.partition("=")
        key = key.strip()
        if key and (override or key not in os.environ):
            os.environ[key] = _parse_env_value(value)


def _model_id(model: str) -> str:
    provider, separator, name = model.strip().partition("/")
    if provider == "sglang" and separator and name.strip():
        return name.strip()
    return model.strip()


def _request(url: str, api_key: str, payload: dict | None = None) -> tuple[int, object]:
    data = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="GET" if payload is None else "POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read().decode("utf-8", errors="replace")
            return response.status, json.loads(body)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        print(f"HTTP {exc.code} from {url}", file=sys.stderr)
        print(detail, file=sys.stderr)
        return exc.code, None


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    preexisting = dict(os.environ)
    _load_env_file(root / ".env.local")
    _load_env_file(root / ".env")
    _load_env_file(root / "secrets.env", override=True)
    os.environ.update(preexisting)

    required = ("LLM_API_KEY", "SGLANG_BASE_URL", "LLM_MODEL")
    missing = [name for name in required if not os.environ.get(name, "").strip()]
    if missing:
        print("Token Factory smoke test needs: " + ", ".join(missing), file=sys.stderr)
        print("Put them in secrets.env or .env.local. The key is not printed.", file=sys.stderr)
        return 2

    base = os.environ["SGLANG_BASE_URL"].rstrip("/")
    model = _model_id(os.environ["LLM_MODEL"])
    api_key = os.environ["LLM_API_KEY"].strip()

    status, payload = _request(f"{base}/models", api_key)
    if status != 200 or not isinstance(payload, dict):
        print("Model list probe failed.", file=sys.stderr)
        return 1

    ids = [
        item.get("id", "").strip()
        for item in payload.get("data", [])
        if isinstance(item, dict) and isinstance(item.get("id"), str)
    ]
    if model not in ids:
        print(f"Configured model {model!r} is not in the server model list.", file=sys.stderr)
        print("IDs returned: " + ", ".join(ids[:20]), file=sys.stderr)
        return 1

    status, completion = _request(
        f"{base}/chat/completions",
        api_key,
        {
            "model": model,
            "messages": [
                {"role": "user", "content": "Reply with the single word: ready"}
            ],
            "max_tokens": 16,
            "temperature": 0,
        },
    )
    if status != 200 or not isinstance(completion, dict):
        print("Completion probe failed.", file=sys.stderr)
        return 1

    choices = completion.get("choices") or []
    text = ""
    if choices and isinstance(choices[0], dict):
        message = choices[0].get("message") or {}
        if isinstance(message, dict) and isinstance(message.get("content"), str):
            text = message["content"].strip().replace("\n", " ")[:200]
    usage = completion.get("usage") if isinstance(completion.get("usage"), dict) else {}
    print(f"Token Factory ok. model={model} reply={text!r} usage={usage}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
