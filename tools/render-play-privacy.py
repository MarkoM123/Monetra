"""Generate the same policy content for a public page and native offline view.
Never insert arbitrary HTML; text is escaped. The source must be owner reviewed before merging.
"""
from pathlib import Path
import argparse, html, re

def section(md):
    result = []
    for line in md.splitlines():
        line = line.strip()
        if not line: continue
        # Bold Markdown only, escape every source line first.
        escaped = re.sub(r"\*\*([^*]+)\*\*",r"<strong>\1</strong>",html.escape(line))
        if line.startswith("# "): result.append("<h1>"+escaped[2:]+"</h1>")
        elif line.startswith("## "): result.append("<h2>"+escaped[3:]+"</h2>")
        elif line.startswith("- "): result.append('<p class="item">'+escaped[2:]+"</p>")
        else: result.append("<p>"+escaped+"</p>")
    return "\n".join(result)

parser=argparse.ArgumentParser()
parser.add_argument("--check",action="store_true")
parser.add_argument("--assets",type=Path)
args=parser.parse_args()
sources={lang: Path(f"docs/play/PRIVACY_POLICY_{lang.upper()}.md").read_text(encoding="utf-8") for lang in ("en","sr")}
for lang,md in sources.items():
    assert "Marko Milinkovic" in md and "markomilinkovic10@gmail.com" in md
    assert not re.search(r"\[(?:EFFECTIVE DATE|DATUM PRIMENE|PUBLIC|EMAIL|JAVNI)",md)
    if args.assets:
        args.assets.mkdir(parents=True,exist_ok=True)
        (args.assets/f"policy-{lang}.txt").write_text(re.sub(r"^#{1,2} ","",md.replace("**",""),flags=re.M),encoding="utf-8")
markup = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'">
<title>Monetra — Privacy policy / Politika privatnosti</title>
<style>
:root{color-scheme:light dark;font:16px/1.65 system-ui,sans-serif}
body{margin:0;color:light-dark(#172c2a,#e7eeec);background:light-dark(#f7f8f7,#101516)}
main{max-width:800px;margin:0 auto;padding:28px 22px 64px}
nav{display:flex;gap:1rem;flex-wrap:wrap;border-bottom:1px solid #91a29d;padding-bottom:1rem;margin-bottom:2rem}
h1{line-height:1.2;font-size:2rem;letter-spacing:-.035em}h2{font-size:1.2rem;margin-top:2rem}
p{overflow-wrap:anywhere}.item{padding-left:1.3rem;border-left:2px solid #4a8d78}
a{color:light-dark(#16584a,#8bdebf)}section+section{border-top:1px solid #91a29d;margin-top:3rem;padding-top:2rem}
</style>
</head><body><main><nav aria-label="Language"><a href="#en">English</a> <a href="#sr">Srpski</a></nav>
<section id="en" lang="en">
""" + section(sources["en"]) + '\n</section>\n<section id="sr" lang="sr-Latn">\n' + section(sources["sr"]) + "\n</section></main></body></html>\n"
target=Path("public/privacy.html")
if args.check:
    assert target.read_text(encoding="utf-8")==markup,"Public policy out of sync"
else:
    target.write_text(markup,encoding="utf-8")
