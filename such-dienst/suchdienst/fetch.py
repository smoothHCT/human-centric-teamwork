"""Holt Seiten von fremden Adressen, ohne ins eigene Netz zu gelangen.

Wer den Dienst benutzt, bestimmt die Adressen. Deshalb: nur http und https,
nur öffentliche IP-Adressen (auch nach jeder Weiterleitung), verbunden wird mit
genau der geprüften Adresse, Größe und Dauer sind begrenzt, robots.txt gilt.
"""

import http.client
import ipaddress
import socket
import ssl
import threading
import time
from urllib import robotparser
from urllib.parse import urljoin, urlsplit

AGENT = "SuchDienst/0.1"
MAX_BYTES = 2_000_000
TIMEOUT = 8  # Sekunden je Verbindung und Lesevorgang
DEADLINE = 15  # Sekunden für eine ganze Seite
REDIRECTS = 4
NAT64 = ipaddress.ip_network("64:ff9b::/96")


class Refused(Exception):
    """Diese Adresse wird nicht geholt; die Meldung darf der Anfragende sehen."""


def public(address):
    ip = ipaddress.ip_address(address.split("%")[0])
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    elif ip.version == 6 and ip in NAT64:  # dahinter steckt eine IPv4-Adresse
        ip = ipaddress.ip_address(int(ip) & 0xFFFFFFFF)
    return ip.is_global and not ip.is_multicast


def _cut(sock):
    try:
        sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass  # schon geschlossen


class Fetcher:
    def __init__(self, allowed_ip=public, any_port=False):
        self.allowed_ip = allowed_ip  # (Tests erlauben ihren eigenen Rechner.)
        self.any_port = any_port
        self._robots = {}
        self._lock = threading.Lock()

    def _address(self, host, port):
        try:
            found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        except (OSError, UnicodeError):
            raise Refused("Diesen Rechnernamen gibt es nicht.") from None
        addresses = [entry[4][0] for entry in found]
        # Alle müssen öffentlich sein: sonst entscheidet der Zufall.
        if not addresses or not all(self.allowed_ip(a) for a in addresses):
            raise Refused("Diese Adresse ist nicht öffentlich.")
        return addresses[0]

    def _once(self, url, deadline):
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise Refused("Nur Adressen mit http oder https.")
        if parts.username or parts.password:
            raise Refused("Adressen mit Zugangsdaten werden nicht geholt.")
        try:
            port = parts.port or (443 if parts.scheme == "https" else 80)
        except ValueError:
            raise Refused("Ungültiger Port.") from None
        if not self.any_port and port not in (80, 443):
            raise Refused("Nur die Ports 80 und 443.")
        address = self._address(parts.hostname, port)
        connection = http.client.HTTPConnection(parts.hostname, port, timeout=TIMEOUT)
        watchdog = None
        try:
            raw = socket.create_connection((address, port), TIMEOUT)
            if parts.scheme == "https":
                raw = ssl.create_default_context().wrap_socket(raw, server_hostname=parts.hostname)
            connection.sock = raw
            # Auch wer Byte für Byte antwortet, wird nach der Frist getrennt.
            watchdog = threading.Timer(max(0.1, deadline - time.monotonic()), _cut, [raw])
            watchdog.daemon = True
            watchdog.start()
            path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
            default = port == (443 if parts.scheme == "https" else 80)
            host = f"[{parts.hostname}]" if ":" in parts.hostname else parts.hostname
            connection.request("GET", path, headers={
                "Host": host if default else f"{host}:{port}",
                "User-Agent": AGENT,
                "Accept": "text/html,text/plain;q=0.9,*/*;q=0.1",
                "Accept-Encoding": "identity",
            })
            response = connection.getresponse()
            if response.status in (301, 302, 303, 307, 308):
                return response.status, "", b"", response.getheader("Location", "")
            body = bytearray()
            while len(body) <= MAX_BYTES:
                if time.monotonic() > deadline:
                    raise Refused("Die Seite hat zu lange gebraucht.")
                chunk = response.read1(65536)
                if not chunk:
                    break
                body += chunk
            if time.monotonic() > deadline:
                raise Refused("Die Seite hat zu lange gebraucht.")
            if len(body) > MAX_BYTES:
                raise Refused("Die Seite ist zu groß.")
            return response.status, response.getheader("Content-Type", ""), bytes(body), ""
        except (OSError, http.client.HTTPException, ValueError) as error:
            raise Refused(f"Die Seite ist nicht erreichbar ({type(error).__name__}).") from None
        finally:
            if watchdog:
                watchdog.cancel()
            connection.close()

    def _follow(self, url, deadline, check_robots):
        for _ in range(REDIRECTS + 1):
            if check_robots and not self.allowed_by_robots(url):
                raise Refused("robots.txt der Seite erlaubt das nicht.")
            status, content_type, body, location = self._once(url, deadline)
            if not location:
                return status, content_type, body, url
            url = urljoin(url, location)
        raise Refused("Zu viele Weiterleitungen.")

    def allowed_by_robots(self, url):
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        with self._lock:
            entry = self._robots.get(origin)
        if not entry or time.monotonic() - entry[1] > 3600:
            rules = robotparser.RobotFileParser()
            try:
                status, _, body, _ = self._follow(f"{origin}/robots.txt", time.monotonic() + DEADLINE, False)
            except Refused:
                status, body = 599, b""
            if status == 200:
                rules.parse(body.decode("utf-8", "replace").splitlines())
            elif 400 <= status < 500:
                rules.allow_all = True
            else:  # nicht erreichbar: lieber lassen (RFC 9309)
                rules.disallow_all = True
            entry = (rules, time.monotonic())
            with self._lock:
                if len(self._robots) > 500:
                    self._robots.clear()
                self._robots[origin] = entry
        return entry[0].can_fetch(AGENT, url)

    def get(self, url):
        """→ (Adresse nach Weiterleitungen, Content-Type, Bytes)."""
        status, content_type, body, final = self._follow(url, time.monotonic() + DEADLINE, True)
        if status != 200:
            raise Refused(f"Die Seite antwortet mit {status}.")
        if content_type.split(";")[0].strip().lower() not in ("text/html", "text/plain", "application/xhtml+xml"):
            raise Refused("Das ist keine Textseite.")
        return final, content_type, body
