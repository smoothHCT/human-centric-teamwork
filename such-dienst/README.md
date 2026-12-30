# SuchDienst

Ein kleiner eigener Such- und Recherchedienst, der im selben Format wie
[Tavily](https://docs.tavily.com) antwortet. Erste Version, zum Lernen und für den Eigengebrauch.

| Aufruf | Tut | Punkte |
|---|---|---|
| `POST /search` | sucht; auf Wunsch mit dem Text der Seiten | 1, `advanced` 2 |
| `POST /extract` | holt den reinen Text von bis zu 10 Seiten | 1 je 5 Seiten |
| `POST /research`, `GET /research/{id}` | mehrere Suchen, Seiten lesen, Bericht mit Quellen | 10, `pro` 30 |
| `GET /health` | läuft der Dienst? | – |

Jeder Aufruf außer `/health` braucht `Authorization: Bearer <Schlüssel>`.
Es ist nur der Teil von Tavilys Format nachgebaut, den die Chat-App bis Version 20 benutzt hat, nicht alles.

## Starten

Braucht Docker. In diesem Ordner eine Datei `.env` anlegen (sie wird nicht eingecheckt):

```sh
echo "SD_KEYS=$(openssl rand -hex 24)" > .env
echo "SEARXNG_SECRET=$(openssl rand -hex 32)" >> .env
docker compose up -d --build
```

Ausprobieren:

```sh
. ./.env
curl -s http://127.0.0.1:8080/search -H "Authorization: Bearer $SD_KEYS" \
  -d '{"query": "Wie entsteht ein Vulkan?"}'
```

Ohne Docker: `pip install -r requirements.txt`, ein SearXNG mit eingeschaltetem
JSON-Format bereitstellen, dann
`SD_KEYS=… SEARXNG_URL=http://127.0.0.1:8888 python -m suchdienst.server` (Python 3.13).

## Einstellungen

| Variable | Bedeutung | Vorgabe |
|---|---|---|
| `SD_KEYS` | gültige Schlüssel, mit Komma getrennt, je mindestens 16 Zeichen | – |
| `SD_QUOTA` | Punkte je Schlüssel und Tag | 200 |
| `SD_BACKEND` | `searxng` oder `brave` | `searxng` |
| `BRAVE_KEY` | Schlüssel der [Brave Search API](https://brave.com/search/api/) | – |
| `LLM_URL`, `LLM_MODEL`, `LLM_KEY` | Sprachmodell mit `/chat/completions` für Berichte | keines |

**Ohne Sprachmodell** besteht ein „Bericht“ nur aus den passendsten Stellen der Seiten,
wörtlich und nummeriert. **Mit Modell** plant es die Suchanfragen und schreibt den Bericht,
zum Beispiel über OpenRouter (`LLM_URL=https://openrouter.ai/api/v1`) oder Ollama auf
demselben Rechner (`LLM_URL=http://host.docker.internal:11434/v1`, unter Linux braucht
der Container dafür `extra_hosts: ["host.docker.internal:host-gateway"]`).

## Schutz

- Seiten werden nur von öffentlichen Adressen geholt, auch nach Weiterleitungen
  (gegen Zugriffe auf das eigene Netz), mit Grenzen für Größe und Dauer.
- `robots.txt` wird beachtet; der Dienst meldet sich als `SuchDienst/0.1`.
- Verbrauch je Schlüssel und Tag ist begrenzt, höchstens zwei Recherchen gleichzeitig.

## Bevor andere ihn benutzen

- **HTTPS davor** (zum Beispiel Caddy oder nginx). Ein Handy braucht das ohnehin.
- **Bedingungen der Suchquelle lesen.** Nicht jeder Anbieter erlaubt, seine Treffer als eigenen
  Dienst weiterzugeben. SearXNG fragt Suchmaschinen automatisch ab; sie können das blockieren.
- **Datenschutz und Urheberrecht** klären: Suchanfragen sind persönliche Daten, Seitentexte
  gehören ihren Verfassern.
- Anfragen begrenzt der Dienst nur je Schlüssel und Tag, nicht je Sekunde.

## Tests

```sh
pip install -r requirements.txt
python -m unittest tests.test_dienst
```

Die Tests laufen gegen nachgebaute Seiten und eine nachgebaute Suche.

## Stand

- 9 automatische Tests laufen.
- Einmal mit einem echten SearXNG ausprobiert: Suche und eine Recherche ohne Sprachmodell
  haben funktioniert. Manche Seiten lehnen den Abruf ab (403); dann bleibt nur der Anriss.
  Eine Suchmaschine verlangte ein CAPTCHA und fiel aus.
- **Noch nicht geprüft:** `Dockerfile` und `docker-compose.yml`, die Brave-Suche, ein echtes
  Sprachmodell, Dauerbetrieb auf einem Server.
- Die Chat-App nutzt diesen Dienst nicht; seit Version 21.0 schlägt sie nur in Wikipedia nach.
