# One Sarvam chat call, to check the API key works.  Run:  python scripts/sarvam_hello.py
# The key is read from SARVAM_API_KEY (the environment, or the project's .env file, which git ignores).
import os
from pathlib import Path

from sarvamai import SarvamAI

env_file = Path(__file__).resolve().parent.parent / ".env"
if env_file.exists():
    for line in env_file.read_text(encoding="utf-8").splitlines():
        name, sep, value = line.partition("=")
        if sep and name.strip() and not name.strip().startswith("#"):
            os.environ.setdefault(name.strip(), value.strip().strip('"').strip("'"))

key = os.environ.get("SARVAM_API_KEY")
if not key:
    raise SystemExit("SARVAM_API_KEY is not set. Put it in .env as SARVAM_API_KEY=...")

client = SarvamAI(api_subscription_key=key)
response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Namaste! Introduce yourself in one sentence."}],
)
print(response.choices[0].message.content)
