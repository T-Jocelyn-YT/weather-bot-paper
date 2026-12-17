"""Paper-book settlement, sizing, and ledger migration."""
import asyncio
import inspect
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from sqlalchemy import create_engine, text


def _closed(market_id, first_price, second_price="0"):
    return {
        "id": market_id,
        "closed": True,
        "outcomePrices": [str(first_price), str(second_price)],
    }


class FakeResponse:
    def __init__(self, payload, status_code=200):
        self._payload = payload
        self.status_code = status_code

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


class FakeClient:
    router = None

    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def get(self, url, params=None):
        return self.router.get(url, params)


class ResolutionRouter:
    def __init__(self, events_by_slug, markets=None, search_events=None):
        self.events_by_slug = events_by_slug
        self.markets = markets or {}
        self.search_events = search_events or []
        self.calls = []

    def get(self, url, params=None):
        params = params or {}
        self.calls.append((url, dict(params)))
        if url.endswith("/events") and params.get("slug"):
            return FakeResponse(self.events_by_slug.get(params["slug"], []))
        if "/markets/" in url:
            market_id = url.rstrip("/").split("/")[-1]
            market = self.markets.get(market_id)
            if market is None:
                return FakeResponse({}, 404)
            return FakeResponse(market)
        if url.endswith("/events"):
            return FakeResponse(self.search_events)
        return FakeResponse({}, 404)


class SettlementMatchTests(unittest.TestCase):
    def test_weather_brackets_settle_on_their_own_market(self):
        from backend.core.settlement import fetch_polymarket_resolution

        slug = "highest-temperature-in-chicago-on-december-2-2026"
        cold = _closed("cold", "1", "0")
        hot = _closed("hot", "0", "1")
        router = ResolutionRouter({slug: [{"markets": [cold, hot]}]})
        FakeClient.router = router

        async def run():
            with unittest.mock.patch("backend.core.settlement.httpx.AsyncClient", FakeClient):
                cold_result = await fetch_polymarket_resolution("cold", event_slug=slug)
                hot_result = await fetch_polymarket_resolution("hot", event_slug=slug)
            return cold_result, hot_result

        import unittest.mock
        with unittest.mock.patch("backend.core.settlement.httpx.AsyncClient", FakeClient):
            cold_result, hot_result = asyncio.run(run())

        self.assertEqual(cold_result, (True, 1.0))
        self.assertEqual(hot_result, (True, 0.0))
        self.assertNotEqual(hot_result, cold_result)

    def test_missing_weather_market_does_not_use_first_bracket(self):
        import unittest.mock
        from backend.core.settlement import fetch_polymarket_resolution

        slug = "highest-temperature-in-miami-on-december-2-2026"
        cold = _closed("cold", "1", "0")
        hot = _closed("hot", "0", "1")
        router = ResolutionRouter(
            {slug: [{"markets": [cold, hot]}]},
            search_events=[{"markets": [cold, hot]}],
        )
        FakeClient.router = router

        with unittest.mock.patch("backend.core.settlement.httpx.AsyncClient", FakeClient):
            with self.assertLogs("trading_bot", level="WARNING") as caught:
                result = asyncio.run(
                    fetch_polymarket_resolution("missing-bracket", event_slug=slug)
                )

        self.assertEqual(result, (False, None))
        self.assertNotEqual(result, (True, 1.0))
        joined = "\n".join(caught.output)
        self.assertIn("Refusing markets[0]", joined)
        self.assertIn("missing-bracket", joined)
        self.assertIn("left unsettled", joined)

    def test_btc_single_market_keeps_that_markets_result(self):
        import unittest.mock
        from backend.core.settlement import (
            _parse_market_resolution,
            fetch_polymarket_resolution,
            select_event_market,
        )

        down = _closed("btc-9", "0", "1")
        up = _closed("btc-10", "1", "0")
        self.assertIs(select_event_market([down], "btc-9"), down)
        self.assertEqual(_parse_market_resolution(down), _parse_market_resolution([down][0]))
        self.assertEqual(_parse_market_resolution(down), (True, 0.0))
        self.assertEqual(_parse_market_resolution(up), (True, 1.0))

        slug_down = "btc-updown-5m-1796109000"
        slug_up = "btc-updown-5m-1796109300"
        router = ResolutionRouter({
            slug_down: [{"markets": [down]}],
            slug_up: [{"markets": [up]}],
        })
        FakeClient.router = router

        with unittest.mock.patch("backend.core.settlement.httpx.AsyncClient", FakeClient):
            down_result = asyncio.run(
                fetch_polymarket_resolution("btc-9", event_slug=slug_down)
            )
            up_result = asyncio.run(
                fetch_polymarket_resolution("btc-10", event_slug=slug_up)
            )

        self.assertEqual(down_result, (True, 0.0))
        self.assertEqual(up_result, (True, 1.0))

    def test_numeric_market_id_matches_string_ticker(self):
        from backend.core.settlement import select_event_market

        market = _closed(7471117, "0", "1")
        chosen = select_event_market(
            [_closed("other", "1", "0"), market],
            "7471117",
        )
        self.assertEqual(chosen["id"], 7471117)

    def test_unmatched_id_is_not_the_first_market(self):
        from backend.core.settlement import select_event_market

        markets = [_closed("cold", "1", "0"), _closed("hot", "0", "1")]
        self.assertIsNone(select_event_market(markets, "not-listed"))
        self.assertIsNone(select_event_market(markets, ""))
        self.assertIsNone(select_event_market([], "cold"))


class SizingTests(unittest.TestCase):
    def test_kelly_dollars_convert_at_entry_and_skip_the_ten_contract_floor(self):
        from backend.core.books import open_side_size
        from backend.core.settlement import calculate_pnl

        # $4 stake at $0.50 is 8 contracts, not max(4, 10) and not 4 contracts.
        contracts = open_side_size("weather", 50, 4, 0.5, running=True)
        self.assertEqual(contracts, 8)
        self.assertNotEqual(contracts, 10)
        self.assertNotEqual(contracts, 4)

        trade = SimpleNamespace(direction="yes", size=contracts, entry_price=0.5)
        self.assertEqual(calculate_pnl(trade, 0.0), -4.0)
        self.assertEqual(calculate_pnl(trade, 1.0), 4.0)

    def test_btc_keeps_the_three_percent_cap_without_a_contract_floor(self):
        from backend.core.books import open_side_size

        # 3% of $50 is $1.50. At $0.50 that is 3 contracts, not 10.
        contracts = open_side_size("btc", 50, 75, 0.5, running=True)
        self.assertEqual(contracts, 3)
        self.assertNotEqual(contracts, 10)
        self.assertNotEqual(contracts, 75)

    def test_zero_or_missing_entry_does_not_open(self):
        from backend.core.books import open_side_size

        self.assertIsNone(open_side_size("weather", 50, 4, 0, running=True))
        self.assertIsNone(open_side_size("weather", 50, 4, None, running=True))
        self.assertIsNone(open_side_size("btc", 50, 75, 0, running=True))
        self.assertIsNone(open_side_size("btc", 50, 75, None, running=True))

    def test_open_exposure_stays_inside_one_book(self):
        from backend.core.books import open_side_size

        first = open_side_size("weather", 50, 75, 0.2, running=True, open_exposure=0)
        self.assertEqual(first, 250)  # $50 / $0.20, not 10 contracts and not $75 / $0.20
        spent = first * 0.2
        self.assertEqual(spent, 50)
        self.assertIsNone(open_side_size("weather", 50, 75, 0.2, running=True, open_exposure=spent))
        # The other book still has its own cash.
        self.assertEqual(open_side_size("btc", 50, 75, 0.5, running=True, open_exposure=0), 3)
        self.assertEqual(open_side_size("btc", 50, 75, 0.5, running=True, open_exposure=1.5), 3)

    def test_one_book_pausing_or_going_broke_does_not_block_the_other(self):
        from backend.core.books import apply_trade_pnl, open_side_size

        self.assertIsNone(open_side_size("weather", 50, 4, 0.5, running=False))
        self.assertEqual(open_side_size("btc", 50, 75, 0.5, running=True), 3)

        self.assertIsNone(open_side_size("weather", 9, 4, 0.5, running=True))
        self.assertEqual(open_side_size("btc", 50, 75, 0.5, running=True), 3)

        state = SimpleNamespace(
            btc_bankroll=50.0,
            weather_bankroll=12.0,
            btc_total_pnl=0.0,
            weather_total_pnl=0.0,
            btc_winning_trades=0,
            weather_winning_trades=0,
            bankroll=62.0,
            total_pnl=0.0,
            winning_trades=0,
        )
        apply_trade_pnl(
            state,
            SimpleNamespace(market_type="weather", pnl=-5.0, result="loss"),
        )
        self.assertEqual(state.btc_bankroll, 50.0)
        self.assertEqual(state.weather_bankroll, 7.0)
        self.assertEqual(state.bankroll, 57.0)
        self.assertIsNone(open_side_size("weather", state.weather_bankroll, 4, 0.5, running=True))
        self.assertEqual(
            open_side_size("btc", state.btc_bankroll, 75, 0.5, running=True),
            3,
        )

    def test_book_switches_are_independent(self):
        from backend.core.books import apply_book_control

        state = SimpleNamespace(
            btc_is_running=True,
            weather_is_running=True,
            is_running=True,
        )
        apply_book_control(state, "btc", False)
        self.assertFalse(state.btc_is_running)
        self.assertTrue(state.weather_is_running)
        self.assertTrue(state.is_running)

        apply_book_control(state, "weather", False)
        self.assertFalse(state.is_running)

        apply_book_control(state, "weather", True)
        self.assertFalse(state.btc_is_running)
        self.assertTrue(state.weather_is_running)
        self.assertTrue(state.is_running)

        apply_book_control(state, "all", True)
        self.assertTrue(state.btc_is_running)
        self.assertTrue(state.weather_is_running)

        apply_book_control(state, "all", False)
        self.assertFalse(state.btc_is_running)
        self.assertFalse(state.weather_is_running)
        self.assertFalse(state.is_running)

    def test_scheduler_jobs_use_contract_sizing(self):
        import backend.core.scheduler as scheduler

        for job in (scheduler.scan_and_trade_job, scheduler.weather_scan_and_trade_job):
            source = inspect.getsource(job)
            self.assertIn("open_side_size", source)
            self.assertNotIn("MIN_TRADE_SIZE", source)
            self.assertNotIn("max(trade_size, 10)", source)


class LedgerMigrationTests(unittest.TestCase):
    def test_shared_bankroll_upgrade_keeps_trades_and_legacy_cash(self):
        from backend.models.database import ensure_schema, migrate_shared_bankroll

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "legacy.db"
            engine = create_engine(f"sqlite:///{path}")
            with engine.begin() as conn:
                conn.execute(text(
                    """
                    CREATE TABLE bot_state (
                        id INTEGER PRIMARY KEY,
                        bankroll FLOAT,
                        total_trades INTEGER,
                        winning_trades INTEGER,
                        total_pnl FLOAT,
                        last_run DATETIME,
                        is_running BOOLEAN
                    )
                    """
                ))
                conn.execute(text(
                    """
                    CREATE TABLE trades (
                        id INTEGER PRIMARY KEY,
                        market_ticker VARCHAR,
                        platform VARCHAR,
                        direction VARCHAR,
                        entry_price FLOAT,
                        size FLOAT,
                        settled BOOLEAN,
                        result VARCHAR,
                        pnl FLOAT
                    )
                    """
                ))
                conn.execute(text(
                    "INSERT INTO bot_state (id, bankroll, total_trades, winning_trades, total_pnl, is_running) "
                    "VALUES (1, 9962.88, 3, 1, 1.0, 1)"
                ))
                conn.execute(text(
                    "INSERT INTO trades (id, market_ticker, platform, direction, entry_price, size, settled, result, pnl) "
                    "VALUES (1, 'cold', 'polymarket', 'yes', 0.4, 10, 1, 'loss', -4.0)"
                ))
                conn.execute(text(
                    "INSERT INTO trades (id, market_ticker, platform, direction, entry_price, size, settled, result, pnl) "
                    "VALUES (2, 'btc-1', 'polymarket', 'up', 0.5, 10, 1, 'win', 5.0)"
                ))
                conn.execute(text(
                    "INSERT INTO trades (id, market_ticker, platform, direction, entry_price, size, settled, result, pnl) "
                    "VALUES (3, 'btc-2', 'polymarket', 'up', 0.5, 10, 0, 'pending', NULL)"
                ))

            ensure_schema(engine)
            with engine.begin() as conn:
                conn.execute(text("UPDATE trades SET market_type = 'weather' WHERE id = 1"))

            migrate_shared_bankroll(engine)

            with engine.connect() as conn:
                state = conn.execute(text(
                    "SELECT bankroll, total_trades, total_pnl, btc_bankroll, weather_bankroll, "
                    "btc_total_trades, weather_total_trades, btc_winning_trades, weather_winning_trades, "
                    "btc_is_running, weather_is_running FROM bot_state WHERE id = 1"
                )).one()
                trade_count = conn.execute(text("SELECT COUNT(*) FROM trades")).scalar()
                tickers = [row[0] for row in conn.execute(text(
                    "SELECT market_ticker FROM trades ORDER BY id"
                ))]

            self.assertEqual(trade_count, 3)
            self.assertEqual(tickers, ["cold", "btc-1", "btc-2"])
            self.assertEqual(state.bankroll, 9962.88)
            self.assertEqual(state.total_trades, 3)
            self.assertEqual(state.total_pnl, 1.0)
            self.assertEqual(state.btc_bankroll, 30.0)
            self.assertEqual(state.weather_bankroll, 21.0)
            self.assertEqual(state.btc_total_trades, 2)
            self.assertEqual(state.weather_total_trades, 1)
            self.assertEqual(state.btc_winning_trades, 1)
            self.assertEqual(state.weather_winning_trades, 0)
            self.assertEqual(state.btc_is_running, 1)
            self.assertEqual(state.weather_is_running, 1)

            # A later boot must not split again or delete the ledger.
            with engine.begin() as conn:
                conn.execute(text(
                    "UPDATE bot_state SET is_running = 1, btc_is_running = 1, weather_is_running = 1"
                ))
            migrate_shared_bankroll(engine)
            with engine.connect() as conn:
                again = conn.execute(text(
                    "SELECT bankroll, btc_bankroll, weather_bankroll FROM bot_state"
                )).one()
                trade_count_again = conn.execute(text("SELECT COUNT(*) FROM trades")).scalar()
            self.assertEqual(again.bankroll, 9962.88)
            self.assertEqual(again.btc_bankroll, 30.0)
            self.assertEqual(again.weather_bankroll, 21.0)
            self.assertEqual(trade_count_again, 3)

    def test_paper_lock_and_database_url(self):
        from backend.config import LIVE_ORDERS_ENABLED, PAPER_ONLY, Settings, settings

        self.assertTrue(PAPER_ONLY)
        self.assertFalse(LIVE_ORDERS_ENABLED)
        self.assertIs(settings.SIMULATION_MODE, True)
        self.assertTrue(settings.DATABASE_URL)
        forced = Settings(SIMULATION_MODE=False)
        self.assertIs(forced.SIMULATION_MODE, True)
        forced.require_paper_only()
        self.assertEqual(settings.INITIAL_BTC_BANKROLL, 25.0)
        self.assertEqual(settings.INITIAL_WEATHER_BANKROLL, 25.0)
        self.assertEqual(
            settings.INITIAL_BTC_BANKROLL + settings.INITIAL_WEATHER_BANKROLL,
            50.0,
        )


class EquitySeriesTests(unittest.TestCase):
    def test_settled_curve_splits_weather_bitcoin_and_total(self):
        from datetime import datetime

        from backend.core.books import settled_equity_points

        trades = [
            SimpleNamespace(
                id=1, settled=True, market_type="btc", pnl=5.0,
                timestamp=datetime(2026, 12, 1, 0, 0, 0),
            ),
            SimpleNamespace(
                id=2, settled=False, market_type="weather", pnl=99.0,
                timestamp=datetime(2026, 12, 1, 1, 0, 0),
            ),
            SimpleNamespace(
                id=3, settled=True, market_type="weather", pnl=-2.0,
                timestamp=datetime(2026, 12, 1, 2, 0, 0),
            ),
            SimpleNamespace(
                id=4, settled=True, market_type=None, pnl=1.5,
                timestamp=datetime(2026, 12, 1, 3, 0, 0),
            ),
        ]
        points = settled_equity_points(trades)
        self.assertEqual(len(points), 3)
        self.assertEqual(points[0]["btc_pnl"], 5.0)
        self.assertEqual(points[0]["weather_pnl"], 0.0)
        self.assertEqual(points[0]["pnl"], 5.0)
        self.assertEqual(points[1]["btc_pnl"], 5.0)
        self.assertEqual(points[1]["weather_pnl"], -2.0)
        self.assertEqual(points[1]["pnl"], 3.0)
        self.assertEqual(points[2]["btc_pnl"], 6.5)
        self.assertEqual(points[2]["weather_pnl"], -2.0)
        self.assertEqual(points[2]["pnl"], 4.5)
        self.assertNotIn(99.0, [point["pnl"] for point in points])


class ApiRouteTests(unittest.TestCase):
    def test_side_controls_exist_and_stats_keep_legacy_fields(self):
        from backend.api.main import BotStats, app

        paths = {getattr(route, "path", None) for route in app.routes}
        self.assertIn("/api/bot/start", paths)
        self.assertIn("/api/bot/stop", paths)
        self.assertIn("/api/bot/btc/start", paths)
        self.assertIn("/api/bot/btc/stop", paths)
        self.assertIn("/api/bot/weather/start", paths)
        self.assertIn("/api/bot/weather/stop", paths)
        self.assertIn("/api/stats", paths)

        fields = set(BotStats.model_fields)
        for name in (
            "bankroll",
            "total_trades",
            "winning_trades",
            "win_rate",
            "total_pnl",
            "is_running",
            "last_run",
            "btc_bankroll",
            "weather_bankroll",
            "btc_is_running",
            "weather_is_running",
        ):
            self.assertIn(name, fields)


if __name__ == "__main__":
    unittest.main()
