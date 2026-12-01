"""Last completed scan, kept in memory for the dashboard.

The scheduler is what scans. /api/dashboard reads this snapshot and does not
start another BTC or weather scan.
"""
from datetime import datetime
from typing import Any, List, Optional


class LastScan:
    def __init__(self) -> None:
        self.btc_signals: list = []
        self.btc_markets: list = []
        self.microstructure: Any = None
        self.weather_signals: list = []
        self.weather_forecasts: list = []
        self.btc_scanned_at: Optional[datetime] = None
        self.weather_scanned_at: Optional[datetime] = None

    def store_btc(self, signals: list, markets: list, microstructure: Any) -> None:
        self.btc_signals = list(signals)
        self.btc_markets = list(markets)
        self.microstructure = microstructure
        self.btc_scanned_at = datetime.utcnow()

    def store_weather(self, signals: list, forecasts: list) -> None:
        self.weather_signals = list(signals)
        self.weather_forecasts = list(forecasts)
        self.weather_scanned_at = datetime.utcnow()


last_scan = LastScan()
