"""Read and write the published data file, encrypted when DATA_PASSWORD is set.

The encrypted file holds only ciphertext and the parameters needed to unlock it:
the app asks for the password and decrypts in the browser with Web Crypto.
AES-256-GCM, key from PBKDF2-HMAC-SHA256. The salt is kept across runs so a device
that has unlocked once stays unlocked; a fresh IV is used on every write.
"""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ITERATIONS = 310_000
b64 = lambda raw: base64.b64encode(raw).decode()


def derive_key(password: str, salt: bytes, iterations: int = ITERATIONS) -> bytes:
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations)
    return kdf.derive(password.encode())


def read(path: Path, password: str | None) -> tuple[dict, bytes | None]:
    """The stored data (empty if none) and the salt to reuse."""
    if not path.exists():
        return {}, None
    stored = json.loads(path.read_text())
    if not stored.get("encrypted"):
        return stored, None
    if not password:
        raise RuntimeError("The published data is encrypted but DATA_PASSWORD is not set.")
    salt = base64.b64decode(stored["salt"])
    key = derive_key(password, salt, stored.get("iterations", ITERATIONS))
    try:
        plain = AESGCM(key).decrypt(base64.b64decode(stored["iv"]), base64.b64decode(stored["data"]), None)
    except Exception as err:  # wrong password, or a damaged file
        raise RuntimeError("Could not decrypt the published data. Was DATA_PASSWORD changed?") from err
    return json.loads(plain), salt


def write(path: Path, data: dict, password: str | None, salt: bytes | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not password:
        path.write_text(json.dumps(data, indent=1) + "\n")
        return
    salt = salt or os.urandom(16)
    iv = os.urandom(12)
    cipher = AESGCM(derive_key(password, salt)).encrypt(iv, json.dumps(data, separators=(",", ":")).encode(), None)
    path.write_text(json.dumps({
        "encrypted": 1, "cipher": "AES-256-GCM", "kdf": "PBKDF2-SHA256", "iterations": ITERATIONS,
        "salt": b64(salt), "iv": b64(iv), "data": b64(cipher),
    }) + "\n")
