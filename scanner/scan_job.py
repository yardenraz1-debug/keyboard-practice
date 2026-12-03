"""One scan, run by GitHub Actions (.github/workflows/scan.yml): photos of sheet music -> MusicXML.

The app stores the page photos in the private Supabase bucket "scans" and a row in the "scans" table,
then starts this workflow with the scan's id. This script downloads the pages, reads them one by one
(writing the progress to the row), joins them, and writes the MusicXML back to the row. The app picks it
up from there. The photos are deleted at the end.

Needs SUPABASE_URL and SUPABASE_SECRET_KEY (GitHub repository secrets).
Usage: python scanner/scan_job.py <scan id>
"""
import datetime
import json
import os
import sys
import tempfile
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from omr import join_pages, read_page  # noqa: E402

BASE = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SECRET_KEY"]
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}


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


def update(scan_id: str, **fields):
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    call("PATCH", f"/rest/v1/scans?id=eq.{scan_id}", {**fields, "updated_at": now}, extra={"Prefer": "return=minimal"})


def main(scan_id: str):
    rows = call("GET", f"/rest/v1/scans?id=eq.{scan_id}&select=id,owner_id,pages,status")
    if not rows:
        raise SystemExit(f"scan {scan_id} not found")
    scan = rows[0]
    folder_key = f"{scan['owner_id']}/{scan_id}"
    files = [f"{folder_key}/page{n}.jpg" for n in range(1, scan["pages"] + 1)]
    try:
        update(scan_id, status="running", page=0)
        results = []
        with tempfile.TemporaryDirectory() as tmp:
            for n, key in enumerate(files, start=1):
                update(scan_id, page=n)
                data = call("GET", f"/storage/v1/object/scans/{key}", raw=True)
                path = os.path.join(tmp, f"page{n}.jpg")
                with open(path, "wb") as f:
                    f.write(data)
                results.append(read_page(path))
        update(scan_id, status="done", result=join_pages(results))
    except Exception as e:  # noqa: BLE001 - every failure goes back to the app
        update(scan_id, status="error", error=str(e)[:500])
        raise
    finally:
        try:
            call("DELETE", "/storage/v1/object/scans", {"prefixes": files})
        except Exception:  # noqa: BLE001
            pass


if __name__ == "__main__":
    main(sys.argv[1])
