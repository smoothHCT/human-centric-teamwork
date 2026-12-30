"""HTTP-Schnittstelle im Format von Tavily: /search, /extract, /research."""

import hashlib
import hmac
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .backends import SearchFailed
from .config import Config
from .fetch import Fetcher
from .service import Service

MAX_BODY = 20_000


class Quota:
    """Punkte je Schlüssel und Tag. In der Datei steht nur ein Abdruck des Schlüssels."""

    def __init__(self, limit, path):
        self.limit, self.path = limit, path
        self._lock = threading.Lock()
        try:
            with open(path, encoding="utf-8") as file:
                self.data = json.load(file)
        except (OSError, ValueError):
            self.data = {}

    def take(self, key, points):
        name = hashlib.sha256(key.encode()).hexdigest()[:16]
        today = time.strftime("%Y-%m-%d", time.gmtime())
        """Bucht Punkte ab; negative geben welche zurück."""
        with self._lock:
            day = self.data.get("day")
            if day != today:
                self.data = {"day": today, "used": {}}
            used = self.data["used"].get(name, 0)
            if used + points > self.limit:
                return False
            self.data["used"][name] = used + points
            with open(f"{self.path}.tmp", "w", encoding="utf-8") as file:
                json.dump(self.data, file)
            os.replace(f"{self.path}.tmp", self.path)
        return True


class Problem(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def text_of(body, name, limit):
    value = body.get(name)
    if not isinstance(value, str) or not value.strip():
        raise Problem(400, f"'{name}' fehlt.")
    if len(value) > limit:
        raise Problem(400, f"'{name}' ist zu lang.")
    return value.strip()


def make_handler(config, service, quota):
    class Handler(BaseHTTPRequestHandler):
        timeout = 30  # wer nicht zu Ende sendet, wird getrennt
        server_version = "SuchDienst"
        sys_version = ""

        def reply(self, status, data):
            raw = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def key(self):
            given = self.headers.get("Authorization", "").removeprefix("Bearer ").strip().encode()
            for key in config.keys:
                if hmac.compare_digest(given, key.encode()):
                    return key
            raise Problem(401, "Schlüssel fehlt oder ist falsch.")

        def body(self):
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise Problem(411, "Content-Length fehlt.") from None
            if not 0 < length <= MAX_BODY:
                raise Problem(413, "Die Anfrage ist zu groß.")
            try:
                data = json.loads(self.rfile.read(length))
            except ValueError:
                raise Problem(400, "Kein gültiges JSON.") from None
            if not isinstance(data, dict):
                raise Problem(400, "Ein JSON-Objekt wird erwartet.")
            return data

        def pay(self, key, points):
            if not quota.take(key, points):
                raise Problem(432, "This request exceeds your plan's set usage limit.")

        def handle_one(self, work):
            try:
                work()
            except Problem as problem:
                self.reply(problem.status, {"detail": {"error": problem.message}})
            except SearchFailed as error:
                self.reply(502, {"detail": {"error": str(error)}})
            except Exception as error:  # nichts Inneres nach außen
                print(f"Fehler: {type(error).__name__}: {error}")
                self.reply(500, {"detail": {"error": "Interner Fehler."}})

        def do_GET(self):
            def work():
                if self.path == "/health":
                    return self.reply(200, {"ok": True})
                key = self.key()
                if not self.path.startswith("/research/"):
                    raise Problem(404, "Gibt es nicht.")
                job = service.job(key, self.path.removeprefix("/research/").split("?")[0])
                if not job:
                    raise Problem(404, "Diese Recherche gibt es nicht.")
                answer = {"status": job["status"]}
                if job["status"] == "completed":
                    answer.update(content=job["content"], sources=job["sources"])
                self.reply(202 if job["status"] == "in_progress" else 200, answer)

            self.handle_one(work)

        def do_POST(self):
            def work():
                key = self.key()
                body = self.body()
                began = time.monotonic()
                if self.path == "/search":
                    query = text_of(body, "query", 400)
                    count = body.get("max_results", 5)
                    if not isinstance(count, int) or not 1 <= count <= 10:
                        raise Problem(400, "'max_results' muss zwischen 1 und 10 liegen.")
                    advanced = body.get("search_depth") == "advanced"
                    self.pay(key, 2 if advanced else 1)
                    results = service.search(query, count, advanced, bool(body.get("include_raw_content")))
                    self.reply(200, {"query": query, "results": results,
                                     "response_time": round(time.monotonic() - began, 2)})
                elif self.path == "/extract":
                    urls = body.get("urls")
                    urls = [urls] if isinstance(urls, str) else urls
                    if not isinstance(urls, list) or not 1 <= len(urls) <= 10 or not all(isinstance(u, str) and len(u) <= 2000 for u in urls):
                        raise Problem(400, "'urls' braucht 1 bis 10 Adressen.")
                    self.pay(key, (len(urls) + 4) // 5)
                    found, failed = service.read_many(urls)
                    self.reply(200, {"results": [{"url": u, "raw_content": found[u][1]} for u in urls if u in found],
                                     "failed_results": [{"url": u, "error": failed[u]} for u in urls if u in failed],
                                     "response_time": round(time.monotonic() - began, 2)})
                elif self.path == "/research":
                    instruction = text_of(body, "input", 2000)
                    deep = body.get("model") == "pro"
                    self.pay(key, 30 if deep else 10)
                    job_id = service.start_research(key, instruction, deep)
                    if not job_id:
                        quota.take(key, -(30 if deep else 10))
                        raise Problem(429, "Es laufen schon zwei Recherchen.")
                    self.reply(201, {"request_id": job_id, "status": "pending"})
                else:
                    raise Problem(404, "Gibt es nicht.")

            self.handle_one(work)

    return Handler


def main():
    config = Config.from_env()
    service = Service(config, Fetcher())
    handler = make_handler(config, service, Quota(config.quota, config.quota_file))
    server = ThreadingHTTPServer((config.host, config.port), handler)
    print(f"SuchDienst auf http://{config.host}:{config.port} (Suchquelle: {config.backend})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
