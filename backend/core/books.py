"""Separate paper books for BTC and weather.

Kelly `suggested_size` is US dollars (fraction of the signal bankroll).
`Trade.size` is a contract count: settlement pays `size * (1 - entry_price)`
on a win and loses `size * entry_price` on a loss. Contracts are
`stake_usd / entry_price`, so a full loss costs the dollar stake.
A missing or non-positive entry price does not open and does not divide.

There is no 10-contract minimum. The old `bankroll < 10` check remains as
cash on that book only: one book below $10 does not open, and does not
consult the other book.
"""
from typing import Optional

from backend.config import settings

MIN_BOOK_CASH = 10.0
BTC_MAX_TRADE_FRACTION = 0.03


def cash_to_open(bankroll: Optional[float]) -> bool:
    """True when this book still has the cash the scheduler requires."""
    return bankroll is not None and bankroll >= MIN_BOOK_CASH


def dollar_cap_for_book(market_type: str, bankroll: float) -> float:
    """Existing per-trade dollar cap, also limited to this book's cash.

    BTC keeps the 3% of bankroll cap and MAX_TRADE_SIZE.
    Weather keeps WEATHER_MAX_TRADE_SIZE.
    The stake cannot exceed this book's cash, so a wiped book cannot
    fund the other book's orders and a quote larger than the book does
    not open a negative balance.
    """
    if market_type == "weather":
        cap = settings.WEATHER_MAX_TRADE_SIZE
    else:
        cap = min(settings.MAX_TRADE_SIZE, bankroll * BTC_MAX_TRADE_FRACTION)
    return min(float(cap), float(bankroll))


def contracts_from_stake(stake_usd: float, entry_price: Optional[float]) -> Optional[float]:
    """Convert a dollar stake into contract count. None refuses the open."""
    if entry_price is None or entry_price <= 0:
        return None
    if stake_usd is None or stake_usd <= 0:
        return None
    return float(stake_usd) / float(entry_price)


def open_side_size(
    market_type: str,
    bankroll: Optional[float],
    suggested_size_usd: Optional[float],
    entry_price: Optional[float],
    *,
    running: bool,
    dollar_cap: Optional[float] = None,
    open_exposure: float = 0.0,
) -> Optional[float]:
    """Contract count for one paper entry. None means do not open.

    `suggested_size_usd` is the signal's Kelly dollar size. The 10-contract
    floor is not applied. `dollar_cap` overrides the book's default cap
    (the manual BTC endpoint still uses 5% of that book's cash).

    `open_exposure` is dollars already committed by this book's unsettled
    trades (contract count times entry price). The new stake cannot use
    cash that is already committed, and it is skipped when the uncommitted
    remainder is under the $10 opening threshold.
    """
    if not running:
        return None
    if not cash_to_open(bankroll):
        return None
    if suggested_size_usd is None or suggested_size_usd <= 0:
        return None
    remaining = float(bankroll) - float(open_exposure or 0.0)
    if remaining < MIN_BOOK_CASH:
        return None
    cap = dollar_cap_for_book(market_type, float(bankroll)) if dollar_cap is None else float(dollar_cap)
    cap = min(cap, remaining)
    stake = min(float(suggested_size_usd), cap)
    return contracts_from_stake(stake, entry_price)


def apply_book_control(state, book: str, running: bool) -> None:
    """Start or stop one book, or both when book is 'all'.

    The legacy `is_running` flag stays true while either book is running
    so older clients still see a bot that is on.
    """
    if book in ("btc", "all"):
        state.btc_is_running = running
    if book in ("weather", "all"):
        state.weather_is_running = running
    state.is_running = bool(state.btc_is_running or state.weather_is_running)


def book_of_trade(trade) -> str:
    if getattr(trade, "market_type", None) == "weather":
        return "weather"
    return "btc"


def settled_equity_points(trades) -> list:
    """Cumulative settled P&L for the terminal chart.

    Unsettled trades are left out. `pnl` is the combined line. `btc_pnl`
    and `weather_pnl` are that total split by book. The caller passes
    trades in the order they should be drawn.
    """
    btc_pnl = 0.0
    weather_pnl = 0.0
    points = []
    for trade in trades:
        if not getattr(trade, "settled", False):
            continue
        raw = getattr(trade, "pnl", None)
        if raw is None:
            continue
        pnl = float(raw)
        if book_of_trade(trade) == "weather":
            weather_pnl += pnl
        else:
            btc_pnl += pnl
        stamp = getattr(trade, "timestamp", None)
        if hasattr(stamp, "isoformat"):
            stamp = stamp.isoformat()
        point = {
            "timestamp": stamp,
            "pnl": btc_pnl + weather_pnl,
            "btc_pnl": btc_pnl,
            "weather_pnl": weather_pnl,
        }
        trade_id = getattr(trade, "id", None)
        if trade_id is not None:
            point["trade_id"] = trade_id
        points.append(point)
    return points


def apply_trade_pnl(state, trade) -> None:
    """Add one settled trade's P&L to its own book and to the legacy totals."""
    pnl = float(trade.pnl or 0.0)
    won = getattr(trade, "result", None) == "win"
    if book_of_trade(trade) == "weather":
        state.weather_bankroll = float(state.weather_bankroll or 0.0) + pnl
        state.weather_total_pnl = float(state.weather_total_pnl or 0.0) + pnl
        if won:
            state.weather_winning_trades = int(state.weather_winning_trades or 0) + 1
    else:
        state.btc_bankroll = float(state.btc_bankroll or 0.0) + pnl
        state.btc_total_pnl = float(state.btc_total_pnl or 0.0) + pnl
        if won:
            state.btc_winning_trades = int(state.btc_winning_trades or 0) + 1

    state.bankroll = float(state.bankroll or 0.0) + pnl
    state.total_pnl = float(state.total_pnl or 0.0) + pnl
    if won:
        state.winning_trades = int(state.winning_trades or 0) + 1
