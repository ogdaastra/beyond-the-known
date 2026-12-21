"""Downloads every reference image in manifest.json into a folder you can view.

Run: python3 docs/design/references/fetch.py [target]   (default /tmp/btk-references)
Then open the files with your image viewer or the Read tool. Never commit them: game
screenshots are copyrighted, and photos need their credit line wherever they appear.
"""

import json
import pathlib
import sys
import time
import urllib.request

UA = "reference-image-fetch/1.0 (python-urllib; slow, one request at a time)"


def main() -> int:
    target = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/btk-references")
    manifest = json.loads(pathlib.Path(__file__).with_name("manifest.json").read_text("utf-8"))
    items = [i for group in manifest["games"] + manifest["photos"] for i in group["images"]]
    failed = 0
    for item in items:
        dest = target / item["file"]
        if dest.exists() and dest.stat().st_size > 0:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(3):
            try:
                req = urllib.request.Request(item["src"], headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=30) as r:
                    dest.write_bytes(r.read())
                if "wikimedia" in item["src"]:
                    time.sleep(3)  # Wikimedia rate-limits fast clients
                break
            except Exception as e:  # noqa: BLE001 - report and retry any network error
                if attempt == 2:
                    print(f"failed {item['file']}: {e}")
                    failed += 1
                time.sleep(5 + attempt * 10)
    print(f"{len(items) - failed} of {len(items)} images in {target}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
