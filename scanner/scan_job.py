"""Read one scan: photos of sheet music (Supabase bucket "scans") -> MusicXML (scans.result).

Used by both scanners: the GitHub Actions job (.github/workflows/scan.yml, one scan per run) and the worker
on a home computer (worker.py, waits for scans). Whoever claims a queued scan first reads it: the claim
moves it from "queued" to "running" in one update, so a scan is never read twice.

Needs SUPABASE_URL and SUPABASE_SECRET_KEY.
Usage: python scanner/scan_job.py <scan id>
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
from omr import join_pages, read_page  # noqa: E402
from supa import call, now  # noqa: E402


def update(scan_id: str, **fields):
    call("PATCH", f"/rest/v1/scans?id=eq.{scan_id}", {**fields, "updated_at": now()}, extra={"Prefer": "return=minimal"})


def claim(scan_id: str):
    """Take a queued scan; None when someone else already has it (or it isn't queued)."""
    rows = call(
        "PATCH",
        f"/rest/v1/scans?id=eq.{scan_id}&status=eq.queued",
        {"status": "running", "page": 0, "updated_at": now()},
        extra={"Prefer": "return=representation"},
    )
    return rows[0] if rows else None


def process(scan: dict, log=print):
    scan_id = scan["id"]
    files = [f"{scan['owner_id']}/{scan_id}/page{n}.jpg" for n in range(1, scan["pages"] + 1)]
    try:
        results = []
        with tempfile.TemporaryDirectory() as tmp:
            for n, key in enumerate(files, start=1):
                update(scan_id, page=n)
                log(f"scan {scan_id[:8]}: page {n}/{len(files)}")
                data = call("GET", f"/storage/v1/object/scans/{key}", raw=True)
                path = os.path.join(tmp, f"page{n}.jpg")
                with open(path, "wb") as f:
                    f.write(data)
                results.append(read_page(path))
        update(scan_id, status="done", result=join_pages(results))
        log(f"scan {scan_id[:8]}: done")
    except Exception as e:  # noqa: BLE001 - every failure goes back to the app
        update(scan_id, status="error", error=str(e)[:500])
        log(f"scan {scan_id[:8]}: error {e}")
        raise
    finally:
        try:
            call("DELETE", "/storage/v1/object/scans", {"prefixes": files})
        except Exception:  # noqa: BLE001
            pass


def main(scan_id: str):
    scan = claim(scan_id)
    if not scan:
        print(f"scan {scan_id} is not waiting (already taken or finished)")
        return
    process(scan)


if __name__ == "__main__":
    main(sys.argv[1])
