"""Alles Einstellbare kommt aus Umgebungsvariablen."""

import os
from dataclasses import dataclass, field


@dataclass
class Config:
    keys: tuple = ()
    quota: int = 200  # Punkte je Schlüssel und Tag
    backend: str = "searxng"
    searxng_url: str = "http://127.0.0.1:8888"
    brave_key: str = ""
    language: str = "de"
    llm_url: str = ""  # z. B. http://127.0.0.1:11434/v1
    llm_key: str = ""
    llm_model: str = ""
    host: str = "127.0.0.1"
    port: int = 8080
    quota_file: str = field(default="quota.json")

    @staticmethod
    def from_env(env=os.environ):
        config = Config(
            keys=tuple(k.strip() for k in env.get("SD_KEYS", "").split(",") if k.strip()),
            quota=int(env.get("SD_QUOTA", "200")),
            backend=env.get("SD_BACKEND", "searxng"),
            searxng_url=env.get("SEARXNG_URL", "http://127.0.0.1:8888").rstrip("/"),
            brave_key=env.get("BRAVE_KEY", ""),
            language=env.get("SD_LANGUAGE", "de"),
            llm_url=env.get("LLM_URL", "").rstrip("/"),
            llm_key=env.get("LLM_KEY", ""),
            llm_model=env.get("LLM_MODEL", ""),
            host=env.get("SD_HOST", "127.0.0.1"),
            port=int(env.get("SD_PORT", "8080")),
            quota_file=env.get("SD_QUOTA_FILE", "quota.json"),
        )
        if not config.keys or any(len(key) < 16 for key in config.keys):
            raise SystemExit("SD_KEYS fehlt oder ein Schlüssel ist kürzer als 16 Zeichen.")
        if config.backend not in ("searxng", "brave"):
            raise SystemExit("SD_BACKEND muss searxng oder brave sein.")
        if config.backend == "brave" and not config.brave_key:
            raise SystemExit("Für SD_BACKEND=brave fehlt BRAVE_KEY.")
        return config
