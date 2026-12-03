"""Sheet-music scanner for the keyboard practice app ("יומן נגינה").

Photos of sheet music -> MusicXML, using homr (https://github.com/liebharc/homr, AGPL-3.0).
Runs as a free Hugging Face Space (Docker). The app's page calls it straight from the phone:

  POST /scan          one or more images (form field "pages")  -> {"id": "..."}
  GET  /scan/{id}     -> {"status": "queued|running|done|error", "page": 1, "pages": 2, "musicxml": "...", "error": "..."}

Pages are read one at a time (homr is CPU heavy) and joined into one score. Results are kept 30 minutes.
"""
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
import xml.etree.ElementTree as ET
from queue import Queue

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

MAX_PAGES = 8
MAX_BYTES = 12 * 1024 * 1024
KEEP_SECONDS = 30 * 60

app = FastAPI(title="homr scanner")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])

jobs: dict[str, dict] = {}
queue: Queue = Queue()
lock = threading.Lock()


def run_homr(image_path: str) -> str:
    """One page -> MusicXML text."""
    proc = subprocess.run(["homr", "--no-title", image_path], capture_output=True, text=True, timeout=600)
    out = os.path.splitext(image_path)[0] + ".musicxml"
    if proc.returncode != 0 or not os.path.exists(out):
        raise RuntimeError((proc.stderr or proc.stdout or "homr failed")[-500:])
    with open(out, encoding="utf-8") as f:
        return f.read()


def strip_ns(xml: str) -> str:
    return re.sub(r"<!DOCTYPE[^>]*>", "", xml)


def join_pages(pages: list[str]) -> str:
    """Append the measures of every page to the first page's parts (same part order), renumbering bars."""
    if len(pages) == 1:
        return pages[0]
    first = ET.fromstring(strip_ns(pages[0]))
    parts = first.findall("part")
    number = sum(len(p.findall("measure")) for p in parts[:1])
    for xml in pages[1:]:
        doc = ET.fromstring(strip_ns(xml))
        for i, part in enumerate(doc.findall("part")):
            if i >= len(parts):
                break
            measures = part.findall("measure")
            for j, m in enumerate(measures):
                m.set("number", str(number + j + 1))
                parts[i].append(m)
        number += len(doc.findall("part")[0].findall("measure")) if doc.findall("part") else 0
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(first, encoding="unicode")


def worker():
    while True:
        job_id, folder, files = queue.get()
        job = jobs.get(job_id)
        if job is None:
            continue
        try:
            job["status"] = "running"
            results = []
            for n, path in enumerate(files, start=1):
                job["page"] = n
                results.append(run_homr(path))
            job["musicxml"] = join_pages(results)
            job["status"] = "done"
        except Exception as e:  # noqa: BLE001 - report any failure to the app
            job["status"] = "error"
            job["error"] = str(e)
        finally:
            job["finished"] = time.time()
            shutil.rmtree(folder, ignore_errors=True)


def cleanup():
    while True:
        time.sleep(300)
        now = time.time()
        with lock:
            for k in [k for k, j in jobs.items() if now - j.get("finished", j["created"]) > KEEP_SECONDS]:
                jobs.pop(k, None)


threading.Thread(target=worker, daemon=True).start()
threading.Thread(target=cleanup, daemon=True).start()


@app.get("/")
def health():
    return {"ok": True, "service": "homr scanner", "waiting": queue.qsize()}


@app.post("/scan")
async def scan(pages: list[UploadFile] = File(...)):
    if not pages or len(pages) > MAX_PAGES:
        raise HTTPException(400, f"1 to {MAX_PAGES} pages")
    folder = tempfile.mkdtemp(prefix="scan-")
    files = []
    for i, page in enumerate(pages):
        data = await page.read()
        if not data or len(data) > MAX_BYTES:
            shutil.rmtree(folder, ignore_errors=True)
            raise HTTPException(400, "each page must be an image up to 12 MB")
        ext = os.path.splitext(page.filename or "")[1].lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp"):
            ext = ".jpg"
        path = os.path.join(folder, f"page{i + 1}{ext}")
        with open(path, "wb") as f:
            f.write(data)
        files.append(path)
    job_id = uuid.uuid4().hex
    with lock:
        jobs[job_id] = {"status": "queued", "page": 0, "pages": len(files), "created": time.time()}
    queue.put((job_id, folder, files))
    return {"id": job_id, "ahead": queue.qsize() - 1}


@app.get("/scan/{job_id}")
def result(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "unknown scan (results are kept 30 minutes)")
    return {k: v for k, v in job.items() if k in ("status", "page", "pages", "musicxml", "error")}
