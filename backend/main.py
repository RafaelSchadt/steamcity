"""Entrypoint fino para compatibilidade com `uvicorn main:app` e `uvicorn backend.main:app`."""

from pathlib import Path
import sys

_BACKEND_DIR = str(Path(__file__).resolve().parent)
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from api.app import app

__all__ = ["app"]
