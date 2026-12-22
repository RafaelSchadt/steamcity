from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent.parent
FRONTEND = ROOT / "frontend"


def strip_comments_and_strings(src: str) -> str:
    out = []
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if ch == "/" and nxt == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if ch == "/" and nxt == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                if src[i] == "\n":
                    out.append("\n")
                i += 1
            i += 2
            continue
        if ch in ("'", '"', "`"):
            quote = ch
            i += 1
            while i < n and src[i] != quote:
                if src[i] == "\\":
                    i += 2
                    continue
                if src[i] == "\n":
                    out.append("\n")
                i += 1
            i += 1
            out.append('""')
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def check_balanced_delimiters(path: Path, clean: str) -> list[str]:
    errors = []
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}
    line = 1
    for ch in clean:
        if ch == "\n":
            line += 1
        elif ch in "([{":
            stack.append((ch, line))
        elif ch in ")]}":
            if not stack or stack[-1][0] != pairs[ch]:
                errors.append(f"{path.relative_to(ROOT)}:{line} mismatched '{ch}'")
                return errors
            stack.pop()
    if stack:
        ch, ln = stack[-1]
        errors.append(f"{path.relative_to(ROOT)}:{ln} unclosed '{ch}'")
    return errors


def check_imports(js_files: list[Path]) -> list[str]:
    errors = []
    import_re = re.compile(r"""from\s+["'](\.[^"']+)["']""")
    stale_v_re = re.compile(r"""\?v=""")

    for jf in js_files:
        text = jf.read_text(encoding="utf-8")
        if stale_v_re.search(text):
            errors.append(f"{jf.relative_to(ROOT)} still has manual '?v=' query string")
        for m in import_re.finditer(text):
            rel = m.group(1)
            target = (jf.parent / rel).resolve()
            if not target.exists():
                errors.append(f"{jf.relative_to(ROOT)} broken import -> {rel}")
    return errors


def check_geometries_and_calls(js_files: list[Path]) -> list[str]:
    errors = []
    defined_geos = set()
    used_geos = []

    lib_assign_re = re.compile(r"\blib\.([a-zA-Z0-9_]+)\s*=")
    place_call_re = re.compile(r"\b(placeLocal|placePart|push)\s*\(\s*[\"']([a-zA-Z0-9_]+)[\"']")
    arch_field_re = re.compile(r"\b(?:base|shaft|mid|setback|crown|accent)\s*:\s*[\"']([a-zA-Z0-9_]+)[\"']")

    for jf in js_files:
        text = jf.read_text(encoding="utf-8")
        for m in lib_assign_re.finditer(text):
            defined_geos.add(m.group(1))
        for m in place_call_re.finditer(text):
            fn_name, geo_key = m.group(1), m.group(2)
            if fn_name == "push" and jf.name != "terrainBuilder.js":
                continue
            used_geos.append((jf, fn_name, geo_key))
        for m in arch_field_re.finditer(text):
            used_geos.append((jf, "archetype", m.group(1)))

    for jf, ctx, key in used_geos:
        if key not in defined_geos:
            errors.append(f"{jf.relative_to(ROOT)} ({ctx}) references missing geometry '{key}'")

    return errors


def main() -> int:
    js_files = sorted(FRONTEND.rglob("*.js"))
    all_errors = []

    for jf in js_files:
        raw = jf.read_text(encoding="utf-8")
        clean = strip_comments_and_strings(raw)
        all_errors.extend(check_balanced_delimiters(jf, clean))

    all_errors.extend(check_imports(js_files))
    all_errors.extend(check_geometries_and_calls(js_files))

    if all_errors:
        print("VERIFICATION FAILED:")
        for err in all_errors:
            print(" -", err)
        return 1

    print(f"OK: Verified {len(js_files)} modular JS files with zero delimiter, import, or geometry errors.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
