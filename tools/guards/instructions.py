"""Keep the written instructions short, current and consistent.

Checks that AGENTS.md stays short, that nothing active points at a file that is gone or at a retired
way of working, and that the feature checklist is valid.
"""

from pathlib import Path
import re
import subprocess
import sys

import features

ROOT = Path(__file__).resolve().parents[2]
# CLAUDE.md is read in full in every session, and long instructions are followed less well.
MAX_LINES = 200
RETIRED = re.compile(
    # The bulk image review that REFERENCES.md replaced (D-049).
    r"references/fetch\.py|(?:/tmp/)?btk-references\b"
    r"|\bopen\s+and\s+(?:view|review)\s+every\s+image\b"
    r"|\b(?:download|load|fetch|review|view)\s+(?:all|every)\s+(?:the\s+)?"
    r"(?:old|archived|legacy)\s+(?:reference\s+)?images\b"
    # The six-agent files that features.json, NOTES.md and AGENTS.md replaced (D-056).
    r"|\b(?:TASK_BOARD|PRIORITIES|HANDOFFS|OWNERSHIP)\.md\b|\bownership\.json\b"
    r"|docs/project/(?:handoffs|agents|launch-kit)/|\bprompts/(?:SOLO|COORDINATOR|AGENT_\d)\b",
    re.IGNORECASE,
)
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")


def tracked(root: Path, *patterns: str) -> list[Path]:
    names = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--", *patterns],
        cwd=root, capture_output=True, text=True, check=True,
    ).stdout.splitlines()
    return [root / name for name in sorted(set(names)) if (root / name).is_file()]


def check(root: Path) -> list[str]:
    failures = []
    active = tracked(
        root, "AGENTS.md", "CLAUDE.md", "README.md", ".claude", ".github/pull_request_template.md",
        "docs/design/*.md", "docs/project/*.md", "docs/project/prompts", "docs/technical",
    )
    # Records of the past may name what existed then.
    records = {"docs/project/ORIGINAL_PROMPT.md", "docs/project/DECISIONS.md"}
    for path in active:
        name = path.relative_to(root).as_posix()
        text = path.read_text(encoding="utf-8")
        if name not in records:
            for match in RETIRED.finditer(text):
                line = text.count("\n", 0, match.start()) + 1
                failures.append(f"{name}:{line}: refers to retired instructions ({match.group(0)})")
        if path.suffix == ".md":
            for target in LINK.findall(text):
                file = target.split("#")[0]
                if file and "://" not in file and not (path.parent / file).exists():
                    failures.append(f"{name}: broken link to {target}")

    length = len((root / "AGENTS.md").read_text(encoding="utf-8").splitlines())
    if length > MAX_LINES:
        failures.append(f"AGENTS.md: {length} lines; keep it under {MAX_LINES}")
    if "@AGENTS.md" not in (root / "CLAUDE.md").read_text(encoding="utf-8"):
        failures.append("CLAUDE.md: must import @AGENTS.md")

    failures += [f"docs/project/features.json: {p}" for p in features.problems(features.load(root))]
    return failures


if __name__ == "__main__":
    errors = check(ROOT)
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        raise SystemExit(1)
    print("Instructions, links and feature checklist are consistent.")
