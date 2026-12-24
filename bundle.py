"""Make a copy of the viewer that opens directly as a file, without a server.

python3 bundle.py OUT    writes the viewer and the built-in light patterns to OUT
"""

import base64
import gzip
import json
from pathlib import Path
import re
import shutil
import sys

WEB = Path(__file__).resolve().parent / "web"
ASSETS = ["i18n.js", "strings.js", "lesson.js", "gallery.js", "style.css", "lesson.css"]
POLICY = ("default-src 'none'; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; "
          "img-src data:; connect-src 'none'; object-src 'none'")


def bundle(out):
    out.mkdir(parents=True, exist_ok=True)
    module = '<script type="module" src="app.js"></script>'
    page = (WEB / "index.html").read_text()
    if module not in page:
        raise ValueError("index.html has no app.js module")
    page = page.replace(module, '<script defer src="gallery.js"></script><script defer src="viewer.js"></script>')
    page = page.replace("<head>", f'<head><meta http-equiv="Content-Security-Policy" content="{POLICY}">')
    (out / "index.html").write_text(page)
    # Module imports do not work over file: URLs. Keep view.js scoped like its module.
    imports = re.compile(r"^import \{(.+)\} from './view\.js'\n", re.M)
    app = (WEB / "app.js").read_text()
    names = ",".join(imports.findall(app))
    view = re.sub("^export ", "", (WEB / "view.js").read_text(), flags=re.M)
    (out / "viewer.js").write_text(
        f"'use strict';\nconst {{{names}}}=(()=>{{\n{view}\nreturn {{{names}}}\n}})();\n{imports.sub('', app)}")
    for name in ASSETS:
        shutil.copyfile(WEB / name, out / name)


def save(folder, key, data):
    """One script per record: script tags load over file: URLs, fetch does not."""
    folder.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    body = base64.b64encode(gzip.compress(raw, compresslevel=9, mtime=0)).decode()
    (folder / (key.replace("/", "-") + ".js")).write_text(f'window.hkData("{key}","{body}");\n')


def main(out):
    from monitor import Monitor
    from scenes import Scenes

    bundle(out)
    demo = Monitor(Scenes())
    for path in ["meta", "geometry"] + [f"event/{i}" for i in range(demo.src.count)]:
        save(out / "data", path, demo.api("/api/" + path))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
