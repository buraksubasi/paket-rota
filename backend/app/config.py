"""Ortam değişkenleri. Her istekte okunur; yerelde kökteki .env yüklenir."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

DEFAULT_BASE_URL = "https://api.tgoapis.com/integrator"


def load_env_file() -> None:
    # Docker imajında dosya yoktur; değişkenler docker compose / Render'dan gelir.
    load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)


def _env(name: str) -> str:
    return os.getenv(name, "").strip()


@dataclass(frozen=True)
class Settings:
    supplier_id: str
    api_key: str
    api_secret: str
    executor_email: str
    store_id: str
    base_url: str

    @property
    def missing(self) -> list[str]:
        """Boş olan zorunlu değişkenlerin adları (değerleri değil)."""
        required = {
            "TGO_SUPPLIER_ID": self.supplier_id,
            "TGO_API_KEY": self.api_key,
            "TGO_API_SECRET": self.api_secret,
            "TGO_EXECUTOR_EMAIL": self.executor_email,
        }
        return [name for name, value in required.items() if not value]


def trendyol_settings() -> Settings:
    return Settings(
        supplier_id=_env("TGO_SUPPLIER_ID"),
        api_key=_env("TGO_API_KEY"),
        api_secret=_env("TGO_API_SECRET"),
        executor_email=_env("TGO_EXECUTOR_EMAIL"),
        store_id=_env("TGO_STORE_ID"),
        base_url=(_env("TGO_BASE_URL") or DEFAULT_BASE_URL).rstrip("/"),
    )
