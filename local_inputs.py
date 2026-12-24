"""Native macOS file selection. Only the local picker or CLI can supply a path."""

from dataclasses import dataclass
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys

from analysis_core import require
from messages import Problem, describe, text

EXTENSIONS = (".root",)
PICKERS = {"file": "choose_file", "folder": "choose_folder"}


def choose(kind):
    prompt = " / ".join(text(PICKERS[kind]).values())
    script = f"""try
        activate
        set choice to choose {kind} with prompt "{prompt}"
        return POSIX path of choice
    on error number -128
        return ""
    end try"""
    try:
        proc = subprocess.run(
            ["/usr/bin/osascript", "-e", script], capture_output=True, text=True, timeout=180
        )
    except subprocess.TimeoutExpired:
        raise Problem("choose_timeout") from None
    require(proc.returncode == 0, "choose_failed", detail=proc.stderr.strip())
    path = proc.stdout.removesuffix("\n")
    return Path(path) if path else None


def signature(path):
    stat = path.stat()
    return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns


@dataclass(frozen=True)
class Choice:
    path: Path
    stamp: tuple
    remote: object = ""

    @classmethod
    def inspect(cls, path):
        require(
            path.suffix.lower() in EXTENSIONS and not path.is_symlink() and path.is_file(),
            "not_regular",
            types=" ".join(EXTENSIONS),
        )
        path = path.resolve(strict=True)
        return cls(path, signature(path))

    def validate(self):
        require(
            not self.path.is_symlink() and self.stamp == signature(self.path),
            "file_changed",
        )
        require(self.stamp[2] >= 100, "too_short")
        with self.path.open("rb") as f:
            require(f.read(4) == b"root", "not_root")


def scan_folder(folder):
    files = sorted(
        (
            p
            for p in folder.iterdir()
            if not p.name.startswith(".")
            and p.suffix.lower() in EXTENSIONS
            and not p.is_symlink()
            and p.is_file()
        ),
        key=lambda p: p.name.casefold(),
    )
    require(files, "empty_folder", types=" ".join(EXTENSIONS))
    return [Choice.inspect(p) for p in files]


class Library:
    """Transactional switches. Do not apply one file's settings to unrelated files."""

    def __init__(self, demo, factory, folder=None, picker=None):
        self.demo = self.active = demo
        self.picker = picker
        self.factory = factory
        self.current = None
        self.choices = {}
        self.session = secrets.token_hex(16)
        if folder:
            self.set_choices(scan_folder(folder))

    def set_choices(self, files):
        self.choices = {secrets.token_hex(12): f for f in files}

    def catalog(self):
        return dict(
            files=[
                dict(id=k, name=f.path.name, bytes=f.stamp[2], selected=f == self.current)
                for k, f in self.choices.items()
            ],
            current=self.current.path.name if self.current else None,
            folder=next(iter(self.choices.values())).path.parent.name if self.choices else None,
        )

    def switch(self, choice):
        if choice == self.current and choice is None:
            return
        candidate = self.demo
        if choice is not None:
            choice.validate()
            candidate = self.factory(choice)
            try:
                # Validate the first event before replacing the previous view.
                json.dumps(candidate.event(0), allow_nan=False)
                choice.validate()
            except Exception:
                candidate.src.close()
                raise
        old = self.active
        self.active, self.current = candidate, choice
        self.session = secrets.token_hex(16)
        if old is not self.demo:
            old.src.close()

    def action(self, action, key=None):
        if action in PICKERS:
            path = (self.picker or choose)(action)
            if path is None:
                return dict(cancelled=True)
            choices = scan_folder(path) if action == "folder" else [Choice.inspect(path)]
            if len(choices) > 1:
                self.set_choices(choices)
                return self.catalog()
            self.switch(choices[0])
            self.set_choices(choices)
        elif action == "select":
            require(key in self.choices, "reopen_list")
            self.switch(self.choices[key])
        elif action == "demo":
            self.switch(None)
        else:
            raise Problem("bad_action")
        return dict(opened=True)

    def api(self, path):
        if path == "/api/catalog":
            return self.catalog()
        obj = self.active.api(path)
        if path == "/api/meta":
            obj.update(session=self.session, **self.catalog())
        return obj

    def close(self):
        if self.active is not self.demo:
            self.active.src.close()


class RootWorker:
    """Keep incompatible ROOT libraries and native crashes out of the UI server."""

    labels = []
    kind = "simulation"

    def __init__(self, path, source, lib=None, offset=None, links=False, unit=None):
        self.source, self.offset = source, offset
        python, env = sys.executable, os.environ.copy()
        require(lib, "need_environment")
        self.proc = subprocess.Popen(
            [python, "-B", str(Path(__file__).resolve())],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            env=env,
        )
        try:
            info = self.request([str(path), str(lib), source, offset, links, unit])
            self.count, self.geo, self.profile = info["count"], info["geo"], info["profile"]
        except Exception:
            self.close()
            raise

    def request(self, value):
        try:
            self.proc.stdin.write(json.dumps(value).encode() + b"\n")
            self.proc.stdin.flush()
            reply = self.proc.stdout.readline()
        except BrokenPipeError:
            reply = None
        require(reply, "reader_stopped")
        obj = json.loads(reply)
        if "error" in obj:
            error = ValueError(str(obj["error"]))
            error.text = obj["error"]
            raise error
        return obj

    def read(self, i):
        return self.request(i)

    def close(self):
        self.proc.stdin.close()
        try:
            self.proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
        self.proc.stdout.close()


def worker():
    # ROOT writes its own diagnostics to stdout. Keep stdout of the pipe JSON only.
    channel = os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)
    from wcsim import RootSource

    src = None
    for line in sys.stdin.buffer:
        try:
            command = json.loads(line)
            if src is None:
                src = RootSource(*command)
                obj = dict(geo=src.geo, count=src.count, profile=src.profile)
            else:
                obj = src.read(command)
            data = json.dumps(obj, allow_nan=False, separators=(",", ":")).encode()
        except Exception as err:
            data = json.dumps(dict(error=describe(err))).encode()
        channel.write(data + b"\n")
        channel.flush()


if __name__ == "__main__":
    try:
        worker()
    except KeyboardInterrupt:
        pass
