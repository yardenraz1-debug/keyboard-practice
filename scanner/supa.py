"""Tiny Supabase client (REST + storage) for the scanner, with the secret key. Standard library only."""
import datetime
import json
import os
import urllib.request

BASE = os.environ["SUPABASE_URL"].strip().rstrip("/")
KEY = os.environ["SUPABASE_SECRET_KEY"].strip()
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}


def now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def call(method: str, path: str, body=None, raw: bool = False, extra=None):
    data = None
    headers = dict(HEADERS, **(extra or {}))
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as res:
        out = res.read()
        return out if raw else (json.loads(out) if out else None)
