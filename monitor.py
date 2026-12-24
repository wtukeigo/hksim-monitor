"""Local read-only service. A single reader keeps ROOT I/O serialized."""

import argparse
from http.server import HTTPServer, BaseHTTPRequestHandler
import json
from pathlib import Path
from queue import SimpleQueue
import re
import sys
import threading
import uuid
from urllib.parse import urlsplit
from analysis_core import decay_vertices, particle_summary, require, true_signals
from local_inputs import Choice, Library, PICKERS, RootWorker
from messages import Problem, describe
from scenes import Scenes

WEB = Path(__file__).parent / "web"
FILES = {"/": "index.html"} | {"/" + name: name for name in (
    "app.js", "view.js", "i18n.js", "strings.js", "lesson.js", "style.css", "lesson.css")}


class Monitor:
    """One input. Adds what the viewer needs: decay vertices and a particle summary."""

    model = {}

    def __init__(self, source):
        self.src = source

    def event(self, i):
        require(0 <= i < self.src.count, "entry_range")
        return true_signals(self.src.read(i), getattr(self.src, "truth_complete", False))

    def api(self, path):
        if path == "/api/meta":
            return dict(
                source=self.src.source,
                frame=getattr(self.src, "frame", "WCSim"),
                count=self.src.count,
                labels=self.src.labels,
                kind=getattr(self.src, "kind", None),
                profile=self.src.profile,
                model=self.model,
                offset=getattr(self.src, "offset", 950),
                **getattr(self.src, "catalog", {}),
            )
        if path == "/api/geometry":
            return self.src.geo
        if match := re.fullmatch(r"/api/event/(\d+)", path):
            event = self.event(int(match[1]))
            event["particles"] = particle_summary(event)
            event["families"] = decay_vertices(event)
            return event
        raise Problem("bad_path")




class Handler(BaseHTTPRequestHandler):
    timeout = 12

    def do_POST(self):
        self.handle_request(True)

    def do_GET(self):
        self.handle_request(False)

    def handle_request(self, post):
        path = urlsplit(self.path).path
        host = f"127.0.0.1:{self.server.server_port}"
        library = self.server.monitor
        if (
            self.headers.get("Host") != host
            or self.headers.get("Sec-Fetch-Site") == "cross-site"
            or (post and self.headers.get("Origin") != "http://" + host)
        ):
            self.send_error(403)
            return
        try:
            if post or (path.startswith("/api/") and path != "/api/meta"):
                require(
                    self.headers.get("X-HK-Session") == library.session,
                    "switched",
                )
            if post:
                size = int(self.headers.get("Content-Length", 0))
                require(
                    path == "/api/open"
                    and 0 < size <= 512
                    and self.headers.get_content_type() == "application/json",
                    "bad_action",
                )
                payload = json.loads(self.rfile.read(size))
                data = json.dumps(library.action(payload["action"], payload.get("id"))).encode()
                content = "application/json"
            elif path == "/favicon.ico":
                self.send_response(204)
                self.end_headers()
                return
            elif path in FILES:
                data = (WEB / FILES[path]).read_bytes()
                content = (
                    "text/html"
                    if path == "/"
                    else "text/css"
                    if path.endswith("css")
                    else "text/javascript"
                )
            else:
                data = json.dumps(
                    self.server.monitor.api(path), allow_nan=False, separators=(",", ":")
                ).encode()
                content = "application/json"
            self.send_response(200)
        except Exception as err:
            data = json.dumps({"error": describe(err)}).encode()
            content = "application/json"
            self.send_response(400)
        self.send_header("Content-Type", content + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
        )
        self.end_headers()
        try:
            self.wfile.write(data)
        except BrokenPipeError:
            pass




class DesktopPicker:
    """Use the app's private pipes. The web client never supplies a path."""

    allowed = tuple(PICKERS)

    def __init__(self):
        self.replies = SimpleQueue()

    def __call__(self, action):
        require(action in self.allowed, "bad_picker")
        print("pick", action, flush=True)
        reply = self.replies.get()
        return Path(reply) if reply else None

    def listen(self, stream, shutdown):
        try:
            for line in stream:
                self.replies.put(json.loads(line))
        finally:
            self.replies.put(None)
            shutdown()


def main():
    p = argparse.ArgumentParser(description="HKsim Monitor: view the built-in light patterns or a local WCSim ROOT file")
    p.add_argument("--desktop", action="store_true", help=argparse.SUPPRESS)
    p.add_argument("--root", "--input", type=Path, help="WCSim ROOT file to open")
    p.add_argument("--folder", type=Path, help="Folder with several input files")
    p.add_argument("--lib", help="libWCSimRoot of the WCSim version that wrote the file")
    p.add_argument("--source", help="Name for this input")
    p.add_argument(
        "--offset-ns", type=float, help="Only for verified NDigits time basis shared with truth"
    )
    p.add_argument("--verified-photon-ids", action="store_true",
                   help="Only if photon IDs in the file are known to be valid")
    p.add_argument("--vertex-time-unit", choices=["ns", "us", "ms", "s"], help="Time unit of the stored vertices")
    p.add_argument("--port", type=int, default=8782)
    a = p.parse_args()
    if a.desktop:
        if a.root or a.folder:
            p.error("desktop mode manages its own catalog")
        a.port = 0
    if a.source == "demo" or (a.source and not a.root):
        p.error("--source requires --root and a unique name other than demo")
    if not (a.root or a.folder) and (
        a.offset_ns is not None or a.verified_photon_ids or a.vertex_time_unit
    ):
        p.error("verified settings require --root or --folder")
    initial = Choice.inspect(a.root) if a.root else None
    demo, wrap = Monitor(Scenes()), lambda reader, specific: Monitor(reader)

    def load_file(choice):
        specific = choice == initial
        name = (
            a.source
            if specific and a.source
            else choice.path.stem
            + "-"
            + uuid.uuid5(uuid.NAMESPACE_URL, str((choice.remote, str(choice.path)) if choice.remote else (str(choice.path), choice.stamp))).hex[:12]
        )
        options = (a.offset_ns, a.verified_photon_ids, a.vertex_time_unit) if choice in verified else ()
        make = lambda: RootWorker(choice.path, name, a.lib, *options)
        reader = make()
        try:
            return wrap(reader, specific)
        except Exception:
            reader.close()
            raise

    picker = DesktopPicker() if a.desktop else None
    library = Library(demo, load_file, a.folder, picker)
    if initial and not a.folder:
        library.set_choices([initial])
    verified = set(library.choices.values())
    if initial:
        verified.add(initial)
    with HTTPServer(("127.0.0.1", a.port), Handler) as http:
        http.monitor = library
        try:
            if initial:
                library.switch(initial)
            src = library.active.src
            print(
                f"http://127.0.0.1:{http.server_port}   {src.source} • {src.count} entries", flush=True
            )
            if a.desktop:
                # The app owns the write end. Even a forced quit closes the pipe.
                threading.Thread(target=picker.listen, args=(sys.stdin.buffer, http.shutdown),
                                 daemon=True).start()
            http.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            library.close()


if __name__ == "__main__":
    main()
