import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from local_inputs import Library, RootWorker
from messages import TEXT, Problem
from monitor import Monitor
from scenes import Scenes

JAPANESE = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]")


def pairs(value):
    """Every {ja, en} text inside a JSON value."""
    if isinstance(value, dict):
        if "ja" in value:
            yield value
        else:
            for v in value.values():
                yield from pairs(v)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from pairs(v)


class Text(unittest.TestCase):
    def test_messages_have_both_languages(self):
        for key, (ja, en) in TEXT.items():
            with self.subTest(key):
                self.assertTrue(ja and en)
                self.assertIsNone(JAPANESE.search(en))
                holes = [set(re.findall(r"\{\w+\}", s)) for s in (ja, en)]
                self.assertEqual(*holes)

    def test_message_keys_exist(self):
        call = re.compile(r'(?:Problem|text)\("(\w+)"|require\((?:[^()]|\([^()]*\))*?,\s*"(\w+)"')
        for name in ("analysis_core", "local_inputs", "monitor", "wcsim"):
            for found in call.findall((ROOT / f"{name}.py").read_text()):
                self.assertIn("".join(found), TEXT, name)


class Patterns(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.demo = Monitor(Scenes())
        cls.events = [cls.demo.api(f"/api/event/{i}") for i in range(cls.demo.src.count)]

    def test_labelled_as_patterns(self):
        meta = self.demo.api("/api/meta")
        self.assertEqual((meta["kind"], meta["count"], len(meta["samples"])), ("pattern", 8, 8))
        texts = list(pairs(meta)) + [p for e in self.events for p in pairs(e)]
        self.assertGreater(len(texts), 40)
        for p in texts:
            self.assertTrue(p["ja"] and p["en"])
            self.assertIsNone(JAPANESE.search(p["en"]))

    def test_no_invented_physics(self):
        for event in self.events:
            for track in event["tracks"]:
                self.assertIsNone(track["E"])

    def test_same_every_time(self):
        again = Monitor(Scenes())
        for i, event in enumerate(self.events):
            self.assertEqual(json.dumps(event), json.dumps(again.api(f"/api/event/{i}")))

    def test_bad_event_number(self):
        with self.assertRaises(Problem):
            self.demo.api("/api/event/8")


class Files(unittest.TestCase):
    def open(self, name, content):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / name
            path.write_bytes(content)
            library = Library(Monitor(Scenes()), lambda c: Monitor(RootWorker(c.path, "test")), picker=lambda kind: path)
            before = library.active
            with self.assertRaises(Problem) as caught:
                library.action("file")
            self.assertIs(library.active, before)  # the examples stay open
            return caught.exception

    def test_wrong_files_keep_the_examples(self):
        self.assertEqual(self.open("note.txt", b"x").key, "not_regular")
        self.assertEqual(self.open("a.root", b"root").key, "too_short")
        self.assertEqual(self.open("a.root", b"x" * 200).key, "not_root")

    def test_missing_environment_is_explained(self):
        error = self.open("a.root", b"root" + b"\0" * 200)
        self.assertEqual(error.key, "need_environment")
        self.assertIn("--lib", error.text["en"])


class Server(unittest.TestCase):
    def test_local_only(self):
        proc = subprocess.Popen([sys.executable, "-B", str(ROOT / "monitor.py"), "--port", "0"],
                                stdout=subprocess.PIPE, text=True)
        try:
            url = proc.stdout.readline().split()[0]
            self.assertTrue(url.startswith("http://127.0.0.1:"))
            page = urlopen(url).read().decode()
            for name in re.findall(r'(?:src|href)="([\w.]+\.(?:js|css))"', page):
                self.assertEqual(urlopen(url + "/" + name).status, 200)
            meta = json.load(urlopen(url + "/api/meta"))
            self.assertEqual(meta["count"], 8)
            with self.assertRaises(HTTPError):
                urlopen(url + "/api/geometry")  # no session header
            with self.assertRaises(HTTPError):
                urlopen(Request(url, headers={"Host": "example.org"}))
        finally:
            proc.terminate()
            proc.wait()
            proc.stdout.close()


if __name__ == "__main__":
    unittest.main()
