# Local dev server with caching off, so edits show up on a normal reload.
import http.server, functools
class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
http.server.ThreadingHTTPServer(("", 8765), functools.partial(NoCache, directory=__import__("os").path.dirname(__file__) or ".")).serve_forever()
