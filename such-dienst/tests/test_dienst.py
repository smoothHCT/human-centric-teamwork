"""Alles gegen nachgebaute Seiten und eine nachgebaute Suche auf diesem Rechner."""

import json
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from suchdienst.config import Config
from suchdienst import fetch
from suchdienst.fetch import Fetcher, Refused, public
from suchdienst.rank import best
from suchdienst.server import Quota, make_handler
from suchdienst.service import Service

KEY = "test-schluessel-0123456789"
ARTICLE = """<html><head><title>Vulkane erklärt</title></head><body>
<nav>Start Anmelden Newsletter</nav><article><h1>Vulkane</h1>
<p>Ein Vulkan ist eine Stelle, an der Magma aus dem Erdinneren an die Oberfläche tritt. Dort heißt es Lava.</p>
<p>Schildvulkane sind flach und breit, weil ihre Lava dünnflüssig ist und weit fließt. Schichtvulkane sind steil.</p>
<p>Besonders viele Vulkane liegen am Rand der Erdplatten, zum Beispiel rund um den Pazifik.</p>
</article><footer>Impressum Datenschutz</footer></body></html>"""


class Web(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, kind, body, headers=()):
        raw = body.encode() if isinstance(body, str) else body
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(raw)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/robots.txt":
            return self.send(200, "text/plain", "User-agent: *\nDisallow: /privat\n")
        if self.path == "/umleitung":
            return self.send(302, "text/html", "", [("Location", f"http://127.0.0.2:{self.server.server_port}/geheim")])
        if self.path == "/riesig":
            return self.send(200, "text/html", b"x" * 2_100_000)
        if self.path == "/tropft":
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            try:
                for _ in range(100):
                    self.wfile.write(b"x")
                    self.wfile.flush()
                    time.sleep(0.1)
            except OSError:
                pass
            return
        if self.path == "/bild":
            return self.send(200, "image/png", b"\x89PNG")
        return self.send(200, "text/html; charset=utf-8", ARTICLE)


def serve(handler):
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class DienstTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.web = serve(Web)
        cls.page = f"http://127.0.0.1:{cls.web.server_port}"
        # Nur dieser eine Rechner ist erlaubt, alles andere Private bleibt gesperrt.
        cls.fetcher = Fetcher(allowed_ip=lambda a: a == "127.0.0.1", any_port=True)

        def search(config, query, count):
            return [{"title": "Vulkane", "url": f"{cls.page}/vulkane", "snippet": "Kurz."},
                    {"title": "Gesperrt", "url": f"{cls.page}/privat/x", "snippet": "Nur der Anriss."}][:count]

        folder = tempfile.mkdtemp()
        config = Config(keys=(KEY, "zweiter-schluessel-abcdef"), quota=60, quota_file=f"{folder}/q.json")
        service = Service(config, cls.fetcher, search=search)
        cls.api = serve(make_handler(config, service, Quota(config.quota, config.quota_file)))

    @classmethod
    def tearDownClass(cls):
        cls.web.shutdown()
        cls.api.shutdown()

    def call(self, path, body=None, key=KEY):
        request = Request(f"http://127.0.0.1:{self.api.server_port}{path}",
                          None if body is None else json.dumps(body).encode(), {"Authorization": f"Bearer {key}"})
        try:
            with urlopen(request) as response:
                return response.status, json.load(response)
        except HTTPError as error:
            return error.code, json.load(error)

    def test_private_addresses_are_refused(self):
        for address in ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.0.1", "169.254.169.254", "0.0.0.0",
                        "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "100.64.0.1", "224.0.0.1"]:
            self.assertFalse(public(address), address)
        self.assertTrue(public("93.184.215.14"))
        strict = Fetcher()
        for url in ["http://127.0.0.1/", "http://localhost/", "http://2130706433/", "http://[::1]/",
                    "http://169.254.169.254/latest/meta-data/", "file:///etc/passwd", "ftp://example.com/",
                    "http://user:pw@example.com/", "http://93.184.215.14:22/"]:
            with self.assertRaises(Refused, msg=url):
                strict.get(url)

    def test_redirect_robots_size_and_type(self):
        for path, word in [("/umleitung", "robots|öffentlich"), ("/privat/x", "robots"), ("/riesig", "groß"), ("/bild", "keine Textseite")]:
            with self.assertRaisesRegex(Refused, word, msg=path):
                self.fetcher.get(self.page + path)

    def test_a_dripping_page_is_cut_off(self):
        before, fetch.DEADLINE = fetch.DEADLINE, 1
        try:
            began = time.monotonic()
            with self.assertRaises(Refused):
                self.fetcher.get(self.page + "/tropft")
            self.assertLess(time.monotonic() - began, 4)
        finally:
            fetch.DEADLINE = before

    def test_research_with_a_model(self):
        asked = []

        def chat(config, system, user, max_tokens):
            asked.append(user)
            return "1. Vulkane Lava\n- Vulkane Platten" if "Suchanfragen" in system else "# Bericht\nLava [1]."

        config = Config(keys=(KEY,), llm_url="http://modell", llm_model="m")
        service = Service(config, self.fetcher, chat=chat,
                          search=lambda c, q, n: [{"title": "V", "url": f"{self.page}/vulkane", "snippet": ""}])
        content, sources = service.research("Schreibe auf Deutsch.\nThema: Vulkane", False)
        self.assertEqual(content, "# Bericht\nLava [1].")
        self.assertEqual(len(sources), 1)
        self.assertIn("QUELLEN:\n[1]", asked[1])
        self.assertEqual(service._queries("Vulkane", 4)[1:3], ["Vulkane Lava", "Vulkane Platten"])

    def test_ranking(self):
        chosen, score = best("Schildvulkane Lava", "Der Mond ist fern. " * 60 + "Schildvulkane haben dünne Lava.", 1)
        self.assertIn("Schildvulkane", chosen[0])
        self.assertGreater(score, 0)

    def test_search_like_tavily(self):
        status, data = self.call("/search", {"query": "Vulkane Lava", "max_results": 2, "include_raw_content": "text"})
        self.assertEqual(status, 200)
        first, second = data["results"]
        self.assertIn("Schildvulkane", first["raw_content"])
        self.assertNotIn("Newsletter", first["raw_content"])
        self.assertEqual(second["content"], "Nur der Anriss.")  # robots.txt: nicht gelesen
        self.assertIsNone(second["raw_content"])
        status, data = self.call("/search", {"query": "Schildvulkane", "search_depth": "advanced"})
        self.assertIn("Schildvulkane", data["results"][0]["content"])

    def test_extract(self):
        status, data = self.call("/extract", {"urls": [f"{self.page}/vulkane", "http://127.0.0.2/x"]})
        self.assertEqual(status, 200)
        self.assertIn("Magma", data["results"][0]["raw_content"])
        self.assertEqual(data["failed_results"][0]["url"], "http://127.0.0.2/x")

    def test_research(self):
        status, data = self.call("/research", {"input": "Schreibe auf Deutsch.\nThema: Vulkane", "model": "mini"})
        self.assertEqual(status, 201)
        job = data["request_id"]
        self.assertEqual(self.call(f"/research/{job}", key="zweiter-schluessel-abcdef")[0], 404)
        for _ in range(100):
            status, data = self.call(f"/research/{job}")
            if status == 200:
                break
            time.sleep(0.1)
        self.assertEqual(data["status"], "completed")
        self.assertIn("[1]", data["content"])
        self.assertTrue(data["sources"][0]["url"].endswith("/vulkane"))

    def test_keys_input_and_quota(self):
        self.assertEqual(self.call("/search", {"query": "x"}, key="falsch")[0], 401)
        self.assertEqual(self.call("/search", {"query": ""})[0], 400)
        self.assertEqual(self.call("/search", {"query": "a", "max_results": 99})[0], 400)
        self.assertEqual(self.call("/search", {"query": "a" * 30000})[0], 413)
        other = "zweiter-schluessel-abcdef"
        codes = [self.call("/research", {"input": "Thema: A", "model": "pro"}, key=other)[0] for _ in range(3)]
        self.assertEqual(codes[-1], 432)  # 30 + 30 = 60 Punkte sind verbraucht


if __name__ == "__main__":
    unittest.main()
