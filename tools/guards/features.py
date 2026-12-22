"""Read, check and list the feature checklist (docs/project/features.json).

python3 tools/guards/features.py            what is open in the current milestone, and the counts
python3 tools/guards/features.py M5         what is open in another milestone
"""

from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
MILESTONES = ("M3", "M4", "M5", "M6", "M7", "M8")
PEOPLE = {"director", "testers", "hardware"}
TEXT = ("id", "area", "player")


def load(root: Path = ROOT) -> list[dict]:
    return json.loads((root / "docs/project/features.json").read_text(encoding="utf-8"))


def problems(features: list[dict]) -> list[str]:
    found = []
    seen = set()
    for index, feature in enumerate(features):
        name = feature.get("id") or f"entry {index + 1}"
        if any(not str(feature.get(key, "")).strip() for key in TEXT) or not feature.get("check"):
            found.append(f"{name}: needs id, area, player and at least one check")
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", str(feature.get("id", ""))):
            found.append(f"{name}: the id must be lowercase words joined by hyphens")
        if name in seen:
            found.append(f"{name}: the id is used twice")
        seen.add(name)
        if feature.get("milestone") not in MILESTONES:
            found.append(f"{name}: unknown milestone {feature.get('milestone')}")
        if not isinstance(feature.get("passes"), bool):
            found.append(f"{name}: passes must be true or false")
        if feature.get("passes") and not str(feature.get("evidence", "")).strip():
            found.append(f"{name}: passes is true but there is no evidence")
        if feature.get("needs", "director") not in PEOPLE:
            found.append(f"{name}: needs must be one of {', '.join(sorted(PEOPLE))}")
    return found


def current(features: list[dict]) -> str:
    """The first milestone with work left that does not wait for a person."""
    for milestone in MILESTONES:
        if any(f["milestone"] == milestone and not f["passes"] and "needs" not in f for f in features):
            return milestone
    return MILESTONES[-1]


def main() -> None:
    features = load()
    errors = problems(features)
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        raise SystemExit(1)
    milestone = sys.argv[1].upper() if len(sys.argv) > 1 else current(features)
    if milestone not in MILESTONES:
        raise SystemExit(f"Unknown milestone {milestone}. Use one of {', '.join(MILESTONES)}.")
    print(f"{milestone}, open, in working order:")
    for feature in features:
        if feature["milestone"] == milestone and not feature["passes"] and "needs" not in feature:
            print(f"- {feature['id']} ({feature['area']}): {feature['player']}")
            for check in feature["check"]:
                print(f"    check: {check}")
            if feature.get("note"):
                print(f"    note: {feature['note']}")
    waiting = [f for f in features if "needs" in f and not f["passes"]]
    print("\nWaiting for people: " + ", ".join(f"{f['id']} ({f['needs']})" for f in waiting))
    counts = (
        f"{m} {sum(f['passes'] for f in features if f['milestone'] == m)}"
        f"/{sum(f['milestone'] == m for f in features)}"
        for m in MILESTONES
    )
    print("Verified: " + ", ".join(counts))


if __name__ == "__main__":
    main()
