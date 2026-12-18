"""Create a private root .env for native or Compose development."""

import os
import secrets
import sys
from pathlib import Path

from sqlalchemy.engine import make_url

url = sys.argv[1] if len(sys.argv) > 1 else "postgresql+psycopg:///gramsetu"
if make_url(url).drivername != "postgresql+psycopg" or any(c in url for c in "'\r\n"):
    raise SystemExit("Expected a PostgreSQL URL")
with os.fdopen(
    os.open(".env", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
) as out:
    out.write(
        Path(".env.example").read_text().replace("postgresql+psycopg:///gramsetu", url)
    )
    out.write(
        f"DEMO_SECRET={secrets.token_hex(32)}\nPOSTGRES_PASSWORD={secrets.token_hex(32)}\n"
    )
