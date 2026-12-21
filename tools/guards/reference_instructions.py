"""Keep active agent instructions aligned with the current reference guide."""

from html import unescape
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[2]
RETIRED = re.compile(
    r"references/fetch\.py"
    r"|(?:/tmp/)?btk-references\b"
    r"|\bopen\s+and\s+(?:view|review)\s+every\s+image\b"
    r"|\b(?:download|load|fetch|review|view)\s+(?:all|every)\s+"
    r"(?:the\s+)?(?:old|archived|legacy)\s+(?:reference\s+)?images\b"
    r"|\b(?:also\s+requests?\s+the\s+original\s+bundle"
    r"|original\s+bundle\s+review\s+above\s+is\s+still\s+requested)\b",
    re.IGNORECASE,
)


def check(root: Path) -> list[str]:
    prompts = root / "docs/project/prompts"
    kit = root / "docs/project/launch-kit"
    active = [
        root / "AGENTS.md",
        root / "CLAUDE.md",
        root / "docs/design/REFERENCES.md",
        *sorted(prompts.glob("*.md")),
        *sorted((root / "docs/project/handoffs").glob("*.md")),
        kit / "index.html",
        kit / "build.py",
        kit / "status.json",
    ]
    failures = []
    for path in active:
        text = unescape(path.read_text(encoding="utf-8"))
        for match in RETIRED.finditer(text):
            line = text.count("\n", 0, match.start()) + 1
            failures.append(f"{path.relative_to(root)}:{line}: retired reference instruction")

    html = (kit / "index.html").read_text(encoding="utf-8")
    sources = {
        "solo-prompt": "SOLO.md",
        "coord": "COORDINATOR.md",
        **{f"a{i}": f"AGENT_{i}.md" for i in range(1, 7)},
    }
    for target, source in sources.items():
        prompt = re.search(
            r"\x60\x60\x60text\n(.*?)\n\x60\x60\x60",
            (prompts / source).read_text(encoding="utf-8"),
            re.DOTALL,
        )
        copies = re.findall(
            rf'<pre id="{re.escape(target)}">(.*?)</pre>', html, re.DOTALL
        )
        if (
            prompt is None
            or len(copies) != 1
            or unescape(copies[0]) != prompt.group(1)
            or len(re.findall(rf'\bid="{re.escape(target)}"', html)) != 1
            or len(re.findall(rf'\bdata-copy="{re.escape(target)}"', html)) != 1
        ):
            failures.append(
                f"{(kit / 'index.html').relative_to(root)}: "
                f"copy button or embedded prompt differs from {source}; regenerate the launch kit"
            )
    return failures


if __name__ == "__main__":
    errors = check(ROOT)
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        print("Use the current guide in docs/design/REFERENCES.md.", file=sys.stderr)
        raise SystemExit(1)
    print("Active reference instructions and all eight launch-kit prompt copies match.")
