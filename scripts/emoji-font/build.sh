#!/usr/bin/env bash
# Builds public/fonts/relate-emoji.woff2: the emoji in emoji.txt, cut from the twemoji-colr-font
# package (Twemoji as a COLR/CPAL colour font). Authoring only; needs `pyftsubset` (fonttools, with
# brotli) and npm. Prints the `unicode-range` for the @font-face in src/styles/base.css.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$here/../.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

(cd "$work" && npm pack twemoji-colr-font@15.0.3 --silent >/dev/null && tar xzf twemoji-colr-font-*.tgz)
src="$work/package/twemoji.woff2"

unicodes="$(python3 -I - "$here/emoji.txt" <<'PY'
import sys
cps = set()
for line in open(sys.argv[1], encoding='utf8'):
    if line.lstrip().startswith('#'):
        continue
    cps |= {ord(c) for c in line if not c.isspace()}
print(','.join(f'U+{c:X}' for c in sorted(cps)))
PY
)"

# Keep every layout feature: the ZWJ sequences (a technologist, a skin tone, a flag) are ligatures.
pyftsubset "$src" --unicodes="$unicodes" --layout-features='*' --flavor=woff2 --no-hinting \
  --output-file="$root/public/fonts/relate-emoji.woff2"
ls -l "$root/public/fonts/relate-emoji.woff2"

python3 -I - "$unicodes" <<'PY'
import sys
cps = sorted(int(u[2:], 16) for u in sys.argv[1].split(','))
runs, start, prev = [], cps[0], cps[0]
for c in cps[1:]:
    if c != prev + 1:
        runs.append((start, prev)); start = c
    prev = c
runs.append((start, prev))
print('unicode-range: ' + ', '.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in runs) + ';')
PY
