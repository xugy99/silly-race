"""Run the isolated Chrome review against source and a fresh Pages subpath."""
import argparse
import functools
import http.server
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(root, path, output, *, smoke_only=False):
    handler = functools.partial(Handler, directory=str(root))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as site:
        port = site.server_port
        thread = threading.Thread(target=site.serve_forever, daemon=True)
        thread.start()
        try:
            with socket.socket() as debug:
                debug.bind(("127.0.0.1", 0))
                debug_port = debug.getsockname()[1]
            env = dict(os.environ, OCTANE_URL=f"http://127.0.0.1:{port}/{path}",
                       OCTANE_SHOT_DIR=str(output), OCTANE_DEBUG_PORT=str(debug_port),
                       OCTANE_MODERN_REVIEW="0" if smoke_only else "1")
            subprocess.run(["node", "test/editions-browser.mjs"], check=True, cwd=ROOT, env=env)
        finally:
            site.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package-only", action="store_true",
                        help="Retry the full package review after a completed source review")
    parser.add_argument("--smoke-only", action="store_true",
                        help="Run edition entry, race and garage checks without the long capture drive")
    args = parser.parse_args()
    shots = Path(tempfile.mkdtemp(prefix="modern-review-"))
    print(f"Local review files in {shots}", flush=True)
    if not args.package_only:
        run(ROOT, "", shots / "source", smoke_only=args.smoke_only)
    with tempfile.TemporaryDirectory(prefix="modern-pages-") as tmp:
        subprocess.run(["scripts/build-pages.sh", str(Path(tmp) / "game")], cwd=ROOT, check=True)
        run(Path(tmp), "game/", shots / "package", smoke_only=args.smoke_only)
