#!/usr/bin/env python3
"""Local static test server that mirrors public GitHub Pages CORS for SRI scripts."""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class CurioidStaticHandler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        # CURIOID uses sandboxed opaque-origin app frames. Public, read-only
        # static scripts must be fetchable for anonymous SRI verification.
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", default=".")
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    handler = partial(CurioidStaticHandler, directory=args.directory)
    server = ThreadingHTTPServer((args.bind, args.port), handler)
    print(f"Serving {args.directory} on http://{args.bind}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
