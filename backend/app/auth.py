"""Tek ortak parola ve imzalı çerez. Parola veya anahtar yoksa korunan uçlar kapalıdır."""
import hashlib
import hmac
import os
import threading
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

COOKIE = "session"
SESSION_S = 7 * 24 * 3600
MAX_FAILURES = 10
FAILURE_WINDOW_S = 300

router = APIRouter()
_failures: list[float] = []
_lock = threading.Lock()


def _secrets() -> tuple[bytes, bytes]:
    password = os.getenv("APP_PASSWORD", "")
    secret = os.getenv("SESSION_SECRET", "")
    if not password or not secret:
        raise HTTPException(503, "Giriş ayarlanmamış (APP_PASSWORD ve SESSION_SECRET).")
    return password.encode(), secret.encode()


def _sign(expires: str) -> str:
    password, secret = _secrets()
    # Parola da imzaya girer: parola değişince eski oturumlar düşer.
    return hmac.new(secret, expires.encode() + b"\0" + password, hashlib.sha256).hexdigest()


def make_token(expires_at: int) -> str:
    return f"{expires_at}.{_sign(str(expires_at))}"


def require_session(request: Request) -> None:
    _secrets()
    expires, _, signature = request.cookies.get(COOKIE, "").partition(".")
    valid = (
        expires.isascii()
        and expires.isdigit()
        and hmac.compare_digest(signature.encode(), _sign(expires).encode())
        and int(expires) > time.time()
    )
    if not valid:
        raise HTTPException(401, "Oturum açın.")


class LoginRequest(BaseModel):
    password: str = Field(max_length=200)


@router.post("/api/login", status_code=204)
def login(body: LoginRequest, response: Response):
    password, _ = _secrets()
    now = time.time()
    with _lock:
        _failures[:] = [t for t in _failures if now - t < FAILURE_WINDOW_S]
        if len(_failures) >= MAX_FAILURES:
            raise HTTPException(429, "Çok fazla hatalı deneme. Birkaç dakika bekleyin.")
        if not hmac.compare_digest(body.password.encode(), password):
            _failures.append(now)
            raise HTTPException(401, "Parola hatalı.")
        _failures.clear()
    response.set_cookie(
        COOKIE,
        make_token(int(now) + SESSION_S),
        max_age=SESSION_S,
        httponly=True,
        samesite="lax",
        secure=os.getenv("COOKIE_SECURE", "true").lower() != "false",
    )


@router.post("/api/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE)
