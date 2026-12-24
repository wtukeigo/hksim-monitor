#!/bin/bash
# All tests. Python 3.9 or later; Node.js 22 or later for the viewer tests. No packages, no network.
set -euo pipefail
cd "$(dirname "$0")/.."
/usr/bin/env python3 -B -m unittest discover -s tests
node --test tests/view.test.mjs
node tests/check_text.mjs web/i18n.js --text web/strings.js web/lesson.js \
  --code web/index.html web/app.js web/view.js web/gallery.js \
  --swift macos/Strings.swift macos/main.swift macos/Language.swift
