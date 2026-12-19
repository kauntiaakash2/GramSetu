"""Check repository inputs and built assets for this local demo's secret values."""

from pathlib import Path
from subprocess import check_output

from app.config import Settings
from app.security import ACCOUNTS, Identity
from dotenv import dotenv_values

settings = Settings()
identity = Identity(settings)
if not identity.demo:
    raise SystemExit("Run against the synthetic local environment.")
values = [
    settings.demo_secret.get_secret_value(),
    dotenv_values(".env")["POSTGRES_PASSWORD"],
]
values.extend(identity.password(name) for name in ACCOUNTS)
secrets = [s.encode() for s in values]
sources = (
    check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"]
    )
    .decode()
    .split("\0")
)
bundle = Path("frontend/dist")
if not (bundle / "index.html").is_file():
    raise SystemExit("Build the frontend before scanning.")
for path in [Path(p) for p in sources if p] + list(bundle.rglob("*")):
    if not path.is_file():
        continue
    data = path.read_bytes()
    if any(secret in data for secret in secrets):
        raise SystemExit(f"Demo credential detected in {path}")
    if (
        path.suffix == ".js"
        and path.is_relative_to(bundle)
        and any(
            marker in data
            for marker in (b"sb_secret_", b"/auth/demo/session", b"/auth/demo/logout")
        )
    ):
        raise SystemExit(f"Private configuration detected in {path}")
print("Local credential and production bundle exposure checks passed.")
