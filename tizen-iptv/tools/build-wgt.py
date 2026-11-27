#!/usr/bin/env python3
"""Package the Tizen IPTV app as a .wgt (ZIP) file.

Usage:
    python3 tools/build-wgt.py OUTPUT.wgt [--default-url-file PATH]

--default-url-file reads a playlist URL from a local file that is NOT part
of the repository, and writes it into js/defaults.js inside the package only.
Never commit that file or pass its contents through git.

The package is unsigned. Sign it with Tizen Studio before installing on a TV.
"""
import argparse
import os
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXCLUDE_DIRS = {'tools', '.git'}


def build(out_path, default_url=None):
    with zipfile.ZipFile(out_path, 'w', zipfile.ZIP_DEFLATED) as z:
        for folder, dirs, files in os.walk(ROOT):
            dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
            for name in files:
                full = os.path.join(folder, name)
                arc = os.path.relpath(full, ROOT).replace(os.sep, '/')
                if arc == 'js/defaults.js' and default_url:
                    z.writestr(arc, "window.IPTV_DEFAULT_URL = '%s';\n" % default_url)
                else:
                    z.write(full, arc)
    # Sanity check: the manifest must be valid XML and the archive intact.
    import xml.dom.minidom
    with zipfile.ZipFile(out_path) as z:
        assert z.testzip() is None, 'corrupt archive'
        xml.dom.minidom.parseString(z.read('config.xml'))
    print('built', out_path)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('output')
    p.add_argument('--default-url-file')
    a = p.parse_args()
    url = None
    if a.default_url_file:
        with open(a.default_url_file, encoding='utf-8') as f:
            url = f.read().strip()
    build(a.output, url)
    return 0


if __name__ == '__main__':
    sys.exit(main())
