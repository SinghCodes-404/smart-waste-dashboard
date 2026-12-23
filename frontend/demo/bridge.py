"""Hands the page's requests to a FastAPI app that runs in the same browser."""

import asyncio
from collections.abc import Callable
from typing import Any
from urllib.parse import unquote

import anyio.to_thread


async def _run_here(func: Callable[..., Any], *args: Any, **_: Any) -> Any:
    return func(*args)


# The browser gives Python no threads, so work meant for one runs directly.
anyio.to_thread.run_sync = _run_here  # type: ignore[assignment]

_one_at_a_time = asyncio.Lock()


async def request(
    app: Any, method: str, url: str, headers: list[tuple[str, str]], body: bytes
) -> tuple[int, list[tuple[str, str]], bytes]:
    path, _, query = url.partition("?")
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method,
        "scheme": "https",
        "path": unquote(path),
        "raw_path": path.encode(),
        "query_string": query.encode(),
        "root_path": "",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers],
        "client": ("127.0.0.1", 0),
        "server": ("browser", 443),
    }
    asked = False
    status = 500
    answer_headers: list[tuple[str, str]] = []
    parts: list[bytes] = []

    async def receive() -> dict[str, Any]:
        nonlocal asked
        if asked:  # nobody hangs up halfway through
            await asyncio.Event().wait()
        asked = True
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message: dict[str, Any]) -> None:
        nonlocal status
        if message["type"] == "http.response.start":
            status = message["status"]
            answer_headers.extend((k.decode(), v.decode()) for k, v in message["headers"])
        elif message["type"] == "http.response.body":
            parts.append(message.get("body", b""))

    async with _one_at_a_time:
        await app(scope, receive, send)
    return status, answer_headers, b"".join(parts)
