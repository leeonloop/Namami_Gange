#!/usr/bin/env python3
"""Start Namami Gange Python backend (zero-dependency server).

For FastAPI production mode:  pip install fastapi uvicorn
                              uvicorn app.main:app --host 0.0.0.0 --port 8000
"""
import os

from app.server import run

if __name__ == "__main__":
    run(int(os.environ.get("PORT", "8000")))
