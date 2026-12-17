"""Configuration settings for the BTC 5-min trading bot.

This checkout is a paper/simulation fork of
https://github.com/suislanchez/polymarket-kalshi-weather-bot
commit e406394d59c208cc035c4fdf37ebb26636e15a47.
SIMULATION_MODE cannot be turned off. There is no live order client.
"""
from pydantic import field_validator
from pydantic_settings import BaseSettings
from typing import Optional

# Kept as a constant so a later edit has to touch this file on purpose.
PAPER_ONLY = True
LIVE_ORDERS_ENABLED = False


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Database (SQLite for Phase 1, PostgreSQL for production).
    # Relative SQLite paths follow the process working directory. Startup
    # never deletes an existing file. On an ephemeral disk, point this at
    # a file inside the persistent volume.
    DATABASE_URL: str = "sqlite:///./tradingbot.db"

    # API Keys (optional)
    POLYMARKET_API_KEY: Optional[str] = None

    # Kalshi API
    KALSHI_API_KEY_ID: Optional[str] = None
    KALSHI_PRIVATE_KEY_PATH: Optional[str] = None
    KALSHI_ENABLED: bool = True

    # AI API Keys
    GROQ_API_KEY: Optional[str] = None

    # AI Model Configuration
    GROQ_MODEL: str = "llama-3.1-8b-instant"

    # AI Feature Flags
    AI_LOG_ALL_CALLS: bool = True
    AI_DAILY_BUDGET_USD: float = 1.0

    # Bot settings - BTC 5-MIN TRADING
    # Locked. A .env value of false is ignored. See lock_simulation_mode.
    SIMULATION_MODE: bool = True
    # Signal Kelly still sizes off this figure. Do not retarget it when
    # splitting the paper books; that would change the weather signal.
    INITIAL_BANKROLL: float = 10000.0
    # Paper cash for a new database: 25 + 25 = 50 total. An existing shared
    # bankroll is split as 25 plus that side's settled P&L. See
    # migrate_shared_bankroll. Startup does not wipe the ledger.
    INITIAL_BTC_BANKROLL: float = 25.0
    INITIAL_WEATHER_BANKROLL: float = 25.0
    KELLY_FRACTION: float = 0.15  # Fractional Kelly

    # BTC 5-min specific settings
    SCAN_INTERVAL_SECONDS: int = 60  # Scan every minute
    SETTLEMENT_INTERVAL_SECONDS: int = 120  # Check settlements every 2 min
    BTC_PRICE_SOURCE: str = "coinbase"
    MIN_EDGE_THRESHOLD: float = 0.02  # 2% edge required — these are 50/50 markets
    MAX_ENTRY_PRICE: float = 0.55  # Enter up to 55c
    MAX_TRADES_PER_WINDOW: int = 1
    MAX_TOTAL_PENDING_TRADES: int = 20

    # Risk management
    DAILY_LOSS_LIMIT: float = 300.0
    MAX_TRADE_SIZE: float = 75.0
    MIN_TIME_REMAINING: int = 60  # Don't trade windows closing in < 60s
    MAX_TIME_REMAINING: int = 1800  # Trade windows up to 30min out

    # Indicator weights for composite signal (must sum to ~1.0)
    WEIGHT_RSI: float = 0.20
    WEIGHT_MOMENTUM: float = 0.35
    WEIGHT_VWAP: float = 0.20
    WEIGHT_SMA: float = 0.15
    WEIGHT_MARKET_SKEW: float = 0.10

    # Volume filter
    MIN_MARKET_VOLUME: float = 100.0  # Low volume for 5-min markets

    # Weather trading settings
    WEATHER_ENABLED: bool = True
    WEATHER_SCAN_INTERVAL_SECONDS: int = 300  # 5 min
    WEATHER_SETTLEMENT_INTERVAL_SECONDS: int = 1800  # 30 min
    WEATHER_MIN_EDGE_THRESHOLD: float = 0.08  # 8% — weather has more signal than 5-min BTC
    WEATHER_MAX_ENTRY_PRICE: float = 0.70
    WEATHER_MAX_TRADE_SIZE: float = 100.0
    WEATHER_CITIES: str = "nyc,chicago,miami,los_angeles,denver"

    class Config:
        env_file = ".env"

    @field_validator("SIMULATION_MODE", mode="before")
    @classmethod
    def lock_simulation_mode(cls, value):
        """Ignore every attempt to leave paper mode, including SIMULATION_MODE=false."""
        if value is False or (isinstance(value, str) and value.strip().lower() in {"0", "false", "no", "off"}):
            # Caller still gets True. Startup logs this separately.
            return True
        return True

    def require_paper_only(self) -> None:
        """Refuse to continue unless this process is paper-only."""
        if not PAPER_ONLY or LIVE_ORDERS_ENABLED or self.SIMULATION_MODE is not True:
            raise RuntimeError(
                "Refusing to continue: this build is simulation-only and "
                "does not place Kalshi or Polymarket orders."
            )


settings = Settings()
