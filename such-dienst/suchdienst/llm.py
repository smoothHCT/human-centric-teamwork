"""Ein Sprachmodell über die übliche /chat/completions-Schnittstelle (freiwillig)."""

import json
from urllib.request import Request, urlopen


def available(config):
    return bool(config.llm_url and config.llm_model)


def chat(config, system, user, max_tokens=1500):
    headers = {"Content-Type": "application/json"}
    if config.llm_key:
        headers["Authorization"] = f"Bearer {config.llm_key}"
    body = {"model": config.llm_model, "max_tokens": max_tokens, "temperature": 0.2,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
    request = Request(f"{config.llm_url}/chat/completions", json.dumps(body).encode(), headers)
    with urlopen(request, timeout=180) as response:
        return json.load(response)["choices"][0]["message"]["content"].strip()
