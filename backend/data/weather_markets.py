"""Weather temperature market fetcher from Polymarket."""
import httpx
import re
import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import List, Optional

logger = logging.getLogger("trading_bot")

# Map city names/variants found in market titles to our city keys
CITY_ALIASES = {
    "new york": "nyc",
    "nyc": "nyc",
    "new york city": "nyc",
    "chicago": "chicago",
    "miami": "miami",
    "los angeles": "los_angeles",
    "la": "los_angeles",
    "denver": "denver",
}

# Month name to number
MONTH_MAP = {
    "january": 1, "february": 2, "march": 3, "april": 4,
    "may": 5, "june": 6, "july": 7, "august": 8,
    "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4,
    "jun": 6, "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


@dataclass
class WeatherMarket:
    """A weather temperature prediction market."""
    slug: str
    market_id: str
    platform: str
    title: str
    city_key: str
    city_name: str
    target_date: date
    threshold_f: float       # Temperature threshold in Fahrenheit (range low for bins)
    metric: str              # "high" or "low"
    direction: str           # "above", "below", or "between"
    yes_price: float         # Price of YES outcome (0-1)
    no_price: float          # Price of NO outcome (0-1)
    volume: float = 0.0
    closed: bool = False
    threshold_high_f: Optional[float] = None  # Range high when direction == "between"


def _parse_weather_market_title(title: str) -> Optional[dict]:
    """
    Parse a weather market title to extract city, threshold, metric, date.

    Handles patterns like:
    - "Will the high temperature in New York exceed 75°F on March 5?"
    - "NYC high temperature above 80°F on March 10, 2026"
    - "Chicago daily high over 60°F on March 3"
    - "Will Miami's low be above 65°F on March 7?"
    - "Temperature in Denver above 70°F on March 5, 2026"
    """
    title_lower = title.lower()

    # Must be temperature-related
    if not any(kw in title_lower for kw in ["temperature", "temp", "°f", "degrees", "high", "low"]):
        return None

    # Extract city
    city_key = None
    city_name = None
    for alias, key in sorted(CITY_ALIASES.items(), key=lambda x: -len(x[0])):
        if alias in title_lower:
            city_key = key
            from backend.data.weather import CITY_CONFIG
            city_name = CITY_CONFIG[key]["name"]
            break

    if not city_key:
        return None

    # Determine metric (high vs low). "highest" does not contain "low".
    metric = "high"
    if re.search(r'\blow\b', title_lower):
        metric = "low"

    # Current Polymarket daily-high contracts are bins ("between 48-49°F")
    # plus tail contracts ("37°F or below", "56°F or higher"). Reading a bin
    # as a single above/below threshold would score the wrong event.
    range_match = re.search(
        r'between\s+(\d+)\s*[-–]\s*(\d+)\s*°?\s*f',
        title_lower,
    )
    threshold_high_f = None
    if range_match:
        threshold_f = float(range_match.group(1))
        threshold_high_f = float(range_match.group(2))
        if threshold_high_f < threshold_f:
            threshold_f, threshold_high_f = threshold_high_f, threshold_f
        direction = "between"
    else:
        temp_match = re.search(r'(\d+)\s*°?\s*f', title_lower)
        if not temp_match:
            temp_match = re.search(r'(\d+)\s*degrees', title_lower)
        if not temp_match:
            return None
        threshold_f = float(temp_match.group(1))
        direction = "above"
        if any(kw in title_lower for kw in ["below", "under", "less than", "drop below"]):
            direction = "below"

    # Extract date
    target_date = _extract_date(title_lower)
    if not target_date:
        return None

    return {
        "city_key": city_key,
        "city_name": city_name,
        "threshold_f": threshold_f,
        "metric": metric,
        "direction": direction,
        "target_date": target_date,
        "threshold_high_f": threshold_high_f,
    }


def _extract_date(text: str) -> Optional[date]:
    """Extract a date from market title text."""
    today = date.today()

    # Build month name pattern for precise matching
    month_names = "|".join(MONTH_MAP.keys())

    # Pattern: "March 5, 2026" or "March 5 2026" or "March 5"
    for match in re.finditer(rf'({month_names})\s+(\d{{1,2}})(?:\s*,?\s*(\d{{4}}))?', text):
        month_str = match.group(1)
        day = int(match.group(2))
        year = int(match.group(3)) if match.group(3) else today.year

        month = MONTH_MAP.get(month_str)
        if month and 1 <= day <= 31:
            try:
                return date(year, month, day)
            except ValueError:
                continue

    # Pattern: "3/5/2026" or "03/05"
    match = re.search(r'(\d{1,2})/(\d{1,2})(?:/(\d{4}))?', text)
    if match:
        month = int(match.group(1))
        day = int(match.group(2))
        year = int(match.group(3)) if match.group(3) else today.year
        try:
            return date(year, month, day)
        except ValueError:
            pass

    return None


# Public Gamma event slugs, as of December 2026:
#   highest-temperature-in-nyc-on-december-1-2026
# The old /events?tag=Weather and slug_contains queries no longer filter.
CITY_EVENT_SLUG = {
    "nyc": "nyc",
    "chicago": "chicago",
    "miami": "miami",
    "los_angeles": "los-angeles",
    "denver": "denver",
}

CITY_SEARCH_QUERY = {
    "nyc": "highest temperature in NYC",
    "chicago": "highest temperature in Chicago",
    "miami": "highest temperature in Miami",
    "los_angeles": "highest temperature in Los Angeles",
    "denver": "highest temperature in Denver",
}

GAMMA_EVENTS = "https://gamma-api.polymarket.com/events"
GAMMA_SEARCH = "https://gamma-api.polymarket.com/public-search"


def _candidate_weather_slugs(city_keys: List[str]) -> List[str]:
    """Slugs for yesterday through two days ahead. Gamma lists one event per city-day."""
    today = date.today()
    slugs = []
    for city_key in city_keys:
        slug_city = CITY_EVENT_SLUG.get(city_key)
        if not slug_city:
            continue
        for offset in range(-1, 3):
            day = today + timedelta(days=offset)
            month = day.strftime("%B").lower()
            slugs.append(
                f"highest-temperature-in-{slug_city}-on-{month}-{day.day}-{day.year}"
            )
    return slugs


def _date_from_event_slug(event_slug: str) -> Optional[date]:
    """Parse ...-on-december-1-2026. Titles often omit the year."""
    match = re.search(r'on-([a-z]+)-(\d{1,2})-(\d{4})$', event_slug or "")
    if not match:
        return None
    month = MONTH_MAP.get(match.group(1))
    if not month:
        return None
    try:
        return date(int(match.group(3)), month, int(match.group(2)))
    except ValueError:
        return None


async def _fetch_event_by_slug(client: httpx.AsyncClient, slug: str) -> Optional[dict]:
    response = await client.get(GAMMA_EVENTS, params={"slug": slug})
    response.raise_for_status()
    events = response.json()
    if not events:
        return None
    return events[0] if isinstance(events, list) else events


async def fetch_polymarket_weather_markets(city_keys: Optional[List[str]] = None) -> List[WeatherMarket]:
    """
    Fetch open Polymarket daily-high temperature markets.

    Direct slug lookup is the primary path. Public search supplements it
    when a city-day slug is named differently.
    """
    markets: List[WeatherMarket] = []
    keys = city_keys or list(CITY_EVENT_SLUG.keys())
    slugs = _candidate_weather_slugs(keys)

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            for city_key in keys:
                query = CITY_SEARCH_QUERY.get(city_key)
                if not query:
                    continue
                try:
                    response = await client.get(GAMMA_SEARCH, params={"q": query})
                    response.raise_for_status()
                    for event in response.json().get("events", []):
                        slug = event.get("slug") or ""
                        if "temperature" in slug and not event.get("closed"):
                            slugs.append(slug)
                except Exception as e:
                    logger.debug(f"Weather search for {city_key} failed: {e}")

            seen_slugs = set()
            seen_ids = set()
            for slug in slugs:
                if slug in seen_slugs:
                    continue
                seen_slugs.add(slug)
                try:
                    event = await _fetch_event_by_slug(client, slug)
                except Exception as e:
                    logger.debug(f"Weather event {slug} failed: {e}")
                    continue
                if not event:
                    continue
                event_slug = event.get("slug", slug)
                for market_data in event.get("markets", []):
                    market = _parse_polymarket_weather(market_data, event_slug, keys)
                    if market and market.market_id not in seen_ids:
                        seen_ids.add(market.market_id)
                        markets.append(market)

    except Exception as e:
        logger.warning(f"Failed to fetch weather markets: {e}")

    logger.info(f"Found {len(markets)} weather temperature markets")
    return markets


def _parse_polymarket_weather(
    market_data: dict,
    event_slug: str,
    city_keys: Optional[List[str]] = None,
) -> Optional[WeatherMarket]:
    """Parse a Polymarket market dict into a WeatherMarket if it's a temp market."""
    question = market_data.get("question", "") or market_data.get("groupItemTitle", "")
    if not question:
        return None

    parsed = _parse_weather_market_title(question)
    if not parsed:
        return None

    slug_date = _date_from_event_slug(event_slug)
    if slug_date:
        parsed["target_date"] = slug_date

    # Filter by requested cities
    if city_keys and parsed["city_key"] not in city_keys:
        return None

    # Only trade markets for dates in the future (or today)
    if parsed["target_date"] < date.today():
        return None

    # Parse prices
    outcome_prices = market_data.get("outcomePrices", [])
    if isinstance(outcome_prices, str):
        import json
        try:
            outcome_prices = json.loads(outcome_prices)
        except Exception:
            outcome_prices = []

    if not outcome_prices or len(outcome_prices) < 2:
        return None

    try:
        yes_price = float(outcome_prices[0])
        no_price = float(outcome_prices[1])
    except (ValueError, IndexError):
        return None

    # Skip resolved markets
    if market_data.get("closed", False):
        return None
    if yes_price > 0.98 or yes_price < 0.02:
        return None

    volume = float(market_data.get("volume", 0) or 0)

    return WeatherMarket(
        slug=event_slug,
        market_id=str(market_data.get("id", "")),
        platform="polymarket",
        title=question,
        city_key=parsed["city_key"],
        city_name=parsed["city_name"],
        target_date=parsed["target_date"],
        threshold_f=parsed["threshold_f"],
        metric=parsed["metric"],
        direction=parsed["direction"],
        threshold_high_f=parsed.get("threshold_high_f"),
        yes_price=yes_price,
        no_price=no_price,
        volume=volume,
    )
