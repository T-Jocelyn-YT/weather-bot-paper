# Polymarket / Kalshi weather bot (paper only)

This is a simulation copy of [suislanchez/polymarket-kalshi-weather-bot](https://github.com/suislanchez/polymarket-kalshi-weather-bot) at commit `e406394d59c208cc035c4fdf37ebb26636e15a47` (Luis Sanchez, 2026-03-02). The original README is unchanged at [docs/UPSTREAM_README.md](docs/UPSTREAM_README.md).

That commit's README says MIT. The commit has no `LICENSE`, `COPYING`, or `NOTICE` file. This repo does not add one.

It writes paper trades to a local SQLite file. It does not send orders.

## Run it as simulation only

Python 3.10+ and Node 18+.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

The paper API listens on http://127.0.0.1:8741 . `python run.py` starts the same process.

Dashboard, in another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:8742 . Leave `VITE_API_URL` empty. Vite proxies `/api` and `/ws` to port 8741.

## Preview against the live paper API

Production serves JSON only. This builds a static dashboard that reads that API in the browser. It does not deploy anything and it does not change the paper bot.

```bash
cd frontend
npm install
npm run build:preview
cd dist
python3 -m http.server 4173
```

Open http://127.0.0.1:4173 . `frontend/.env.preview` points the build at `https://weather-bot-paper-production.up.railway.app` and sets `VITE_PREVIEW_READONLY`, so scan, start, pause, and trade are omitted. Those actions would post to the live API.

Unsettled P&L is computed in the browser from public Polymarket outcome prices (Yes for Yes/Up, No for No/Down): size × (current price − entry). The paper API's current BTC window quotes fill in if that lookup misses. Blank means no quote. Bankroll, settled P&L, and the equity curve still change only when a trade is settled.

## Windows app

`WeatherBotPaper.exe` is that same read-only preview as a double-clickable 64-bit Windows app. It includes its own browser, so it does not need WebView2, Node, Python, or a terminal. It reads `https://weather-bot-paper-production.up.railway.app` and cannot scan, start, pause, or trade. The window is in Simplified Chinese. The night-earth globe uses the original city markers and a copy of the earth-night texture packaged inside the app, so that picture does not load from the network.

Windows may show SmartScreen ("Windows protected your PC") because the file is not code-signed. Choose More info, then Run anyway.

Rebuild the exe from this repo with `desktop/pack-windows.sh`. That script is for producing the file. Opening the app does not run it.

Leave every secret in `.env.example` empty. Do not add a Kalshi private key, a Polymarket secret, or a wallet.

The scheduler scans BTC 5-minute markets at startup and every 60 seconds, and scans weather at startup and every 5 minutes. `GET /api/dashboard` does not start those scans. It returns the last finished snapshot, plus paper stats and trades from SQLite.

BTC and weather keep separate paper cash. A new database starts at 50 total: Bitcoin 25 and weather 25. They keep separate run switches. `POST /api/bot/start` and `POST /api/bot/stop` still move both books. `POST /api/bot/btc/start`, `POST /api/bot/btc/stop`, `POST /api/bot/weather/start`, and `POST /api/bot/weather/stop` move one book. `/api/stats` still returns `bankroll` and `is_running`, and also returns each book's cash and switch.

## Database file

`DATABASE_URL` selects the database. The default `sqlite:///./tradingbot.db` is a file in the process working directory. Startup creates missing tables and adds missing columns. It does not delete trades, and it does not replace an existing bankroll with a fresh one.

On a host whose working directory is ephemeral, set `DATABASE_URL` to a SQLite file inside the persistent volume, for example `sqlite:////data/tradingbot.db`. This tree does not deploy that volume.

## Where the paper lock lives

`backend/config.py`:

- `PAPER_ONLY = True`
- `LIVE_ORDERS_ENABLED = False`
- `Settings.lock_simulation_mode` forces `SIMULATION_MODE` to true. `SIMULATION_MODE=false` in the environment is ignored.
- `Settings.require_paper_only()` refuses to continue if that lock is off.

`main.py` calls `require_paper_only()` before the server starts. The BTC and weather jobs in `backend/core/scheduler.py` call it again before they record a paper trade.

`backend/data/kalshi_client.py` never reads a private key. `_load_private_key()` raises, and `kalshi_credentials_present()` returns false even if `KALSHI_API_KEY_ID` or `KALSHI_PRIVATE_KEY_PATH` is set. There is no order, cancel, or other write method on that client.

## Why Kalshi stays disconnected

Public Polymarket and Open-Meteo need no key. Kalshi market reads in the upstream client were signed GETs that required an RSA private key. This copy will not load that key, so `/api/kalshi/status` stays disconnected and the weather scan does not add Kalshi markets. No Kalshi order is possible from this tree.

## How weather range markets are scanned

For each configured city and date, the scan asks Polymarket for that city-day's highest-temperature event. It keeps the contracts whose titles are a closed range, `between x–y°F`. The model probability is the share of Open-Meteo GFS ensemble members whose daily high falls inside that range. Edge, fractional Kelly, the per-trade cap, and the rule that skips prices below 2 cents or above 98 cents are unchanged.

Opening a paper trade no longer lifts the position to 10 contracts. `suggested_size` stays a dollar stake from Kelly. `trades.size` is a contract count, because settlement pays `size × (1 − entry price)` on a win and loses `size × entry price` on a loss. Contracts are `stake / entry price`. A missing or zero entry price does not open. Dollars already tied up in that book's unsettled trades are subtracted before the next trade, so one book cannot stack more cash risk than it has. The other book is not affected.

## Deploy files

`railway.json`, `vercel.json`, and `frontend/vercel.json` were removed. They were upstream deploy configs (`python run.py` on Railway, a Vercel static build). This tree has no deploy config. Do not deploy it to Railway, Vercel, or any other host.

## What is still not done

- Live trading is out of scope. Do not point this process at an order API.
- Kalshi markets are not loaded.
- Tail contracts priced under 2 cents or over 98 cents are still skipped.
- Groq and Anthropic helpers are not used by the scan and have no keys.
- Paper P&L stays at the starting bankroll until a market resolves and the settlement job writes a result. A paper row is not a profit figure.
- The percent next to the BTC price in the header is the upstream momentum extrapolation, not a 24-hour change and not paper P&L.
