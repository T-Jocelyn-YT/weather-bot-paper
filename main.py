#!/usr/bin/env python3
"""Paper-only entry point.

Upstream commit e406394d59c208cc035c4fdf37ebb26636e15a47 left this file empty.
The FastAPI app lives in backend.api.main. This launcher starts that app.

SIMULATION_MODE is locked on. This process does not place live orders.
"""
import os

import uvicorn

from backend.config import settings


def main() -> None:
    settings.require_paper_only()
    port = int(os.environ.get("PORT", "8741"))
    print("SIMULATION_MODE is locked on.")
    print("Live Kalshi and Polymarket orders are disabled in this build.")
    print(f"Starting paper server on http://0.0.0.0:{port}")
    print(f"API docs at http://127.0.0.1:{port}/docs")
    uvicorn.run(
        "backend.api.main:app",
        host="0.0.0.0",
        port=port,
        reload=False,
    )


if __name__ == "__main__":
    main()
