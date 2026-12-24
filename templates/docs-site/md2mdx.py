"""Convert plain Markdown docs (docs/*.md, docs/<folder>/*.md, not docs/adr) to Fumadocs .mdx pages.

    python3 md2mdx.py <repo root> https://github.com/<owner>/<repo>/blob/main

Each page gets front matter (title from the H1, description from the first
sentence; pages under 40 characters need a longer one by hand). Links to other
pages become site links, links to repo files become GitHub links, links to
missing files become plain text, and <, >, { and } are escaped outside code.
The .md files are removed: git add -A records the renames.
"""
import re
import sys
from pathlib import Path, PurePosixPath

root = Path(sys.argv[1])
docs = root / "docs"
blob = sys.argv[2].rstrip("/")
pages = {p.relative_to(docs).as_posix() for p in docs.rglob("*.md") if not p.relative_to(docs).as_posix().startswith("adr/")}


def esc(line: str) -> str:
    parts = line.split("`")
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r"[<>{}]", lambda m: {"<": "&lt;", ">": "&gt;", "{": "&#123;", "}": "&#125;"}[m.group()], parts[i])
    return "`".join(parts)


def link(href: str, here: PurePosixPath) -> str:
    if re.match(r"^(https?:|mailto:|#)", href):
        return href
    path, _, frag = href.partition("#")
    target = PurePosixPath(*[p for p in (here.parent / path).parts])
    norm = []
    for part in target.parts:
        if part == "..":
            norm.pop() if norm else None
        elif part != ".":
            norm.append(part)
    rel = "/".join(norm)
    if rel in pages:
        url = "/" + rel[:-3] + "/"
        return url + (f"#{frag}" if frag else "")
    if (docs / rel).exists():
        return f"{blob}/docs/{rel}" + (f"#{frag}" if frag else "")
    if (root / rel).exists():
        return f"{blob}/{rel}" + (f"#{frag}" if frag else "")
    return ""


for name in sorted(pages):
    src = docs / name
    here = PurePosixPath(name)
    lines = src.read_text().split("\n")
    title = re.sub(r"^\d\d ", "", next(l[2:].strip() for l in lines if l.startswith("# "))) if "/" not in name else next(l[2:].strip() for l in lines if l.startswith("# "))
    body = lines[lines.index(next(l for l in lines if l.startswith("# "))) + 1:]
    first = next((l for l in body if l.strip() and not l.startswith(("#", "|", "-", "```", ">"))), title)
    desc = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", first).replace("`", "").replace('"', "'").strip()
    desc = re.split(r"(?<=\.)\s", desc)[0]
    out, fenced = [], False
    for l in body:
        if l.startswith("```"):
            fenced = not fenced
            out.append(l)
            continue
        if fenced:
            out.append(l)
            continue
        l = re.sub(r"<(https?:[^>\s]+)>", r"[\1](\1)", l)
        l = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: (f"[{m.group(1)}](" + link(m.group(2), here) + ")") if link(m.group(2), here) else m.group(1), l)
        out.append(esc(l))
    text = "---\n" + f'title: "{title}"\n' + f'description: "{desc}"\n' + "---\n" + "\n".join(out).strip() + "\n"
    (docs / (name[:-3] + ".mdx")).write_text(text)
    src.unlink()
    print(name, "->", title)
