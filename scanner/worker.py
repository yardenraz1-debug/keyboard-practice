"""The scanner on a home computer: waits for sheet-music scans from the app and reads them with homr.

Every few seconds it looks for a queued scan in Supabase, claims it, reads the pages and writes the notes
back (see scan_job.py). It also tells the app it's on ("scanner_seen" in app_settings) so the scan screen
can say whether the scanner is available. Settings come from config.env next to this file:

  SUPABASE_URL=https://xxxx.supabase.co
  SUPABASE_SECRET_KEY=sb_secret_...

Run: python worker.py   (setup.bat on Windows installs it and starts it with Windows)
"""
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "worker.log")


def log(msg: str):
    line = time.strftime("%Y-%m-%d %H:%M:%S ") + msg
    try:
        print(line, flush=True)
    except Exception:  # noqa: BLE001 - no console under pythonw
        pass
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
        if os.path.getsize(LOG) > 1_000_000:  # keep the log small
            os.replace(LOG, LOG + ".old")
    except OSError:
        pass


def load_config():
    path = os.path.join(HERE, "config.env")
    if os.path.exists(path):
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"'))
    missing = [k for k in ("SUPABASE_URL", "SUPABASE_SECRET_KEY") if not os.environ.get(k) or "xxxx" in os.environ[k] or os.environ[k].endswith("...")]
    if missing:
        log(f"config.env is missing {', '.join(missing)} - fill it in and start again")
        sys.exit(1)


def main():
    load_config()
    sys.path.insert(0, HERE)
    from scan_job import claim, process  # noqa: E402
    from supa import call, now  # noqa: E402

    log("scanner started")
    last_seen = 0.0
    while True:
        try:
            if time.time() - last_seen > 60:
                call("POST", "/rest/v1/app_settings", {"key": "scanner_seen", "value": now(), "updated_at": now()},
                     extra={"Prefer": "resolution=merge-duplicates,return=minimal"})
                last_seen = time.time()
            waiting = call("GET", "/rest/v1/scans?status=eq.queued&select=id&order=created_at&limit=1")
            if waiting:
                scan = claim(waiting[0]["id"])
                if scan:
                    try:
                        process(scan, log)
                    except Exception:  # noqa: BLE001 - already reported to the app; keep waiting for the next
                        log(traceback.format_exc()[-800:])
                    last_seen = 0  # say "I'm here" right after a long scan
                    continue
        except Exception as e:  # noqa: BLE001 - network hiccups, sleep and retry
            log(f"waiting: {e}")
            time.sleep(20)
        time.sleep(4)


if __name__ == "__main__":
    main()
