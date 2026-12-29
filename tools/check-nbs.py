"""Optional live contract check using one public leap-day rate sheet. Never uses app data."""
import json
import math
import sys
import urllib.error
import urllib.request

DAY = "2024-02-29"
QUOTES = ("RSD", "USD", "CHF", "GBP")
URL = ("https://api.frankfurter.dev/v2/providers/nbs/rates"
       "?base=EUR&quotes=RSD,USD,CHF,GBP&date=" + DAY)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check(rows):
    if not isinstance(rows, list) or len(rows) != len(QUOTES):
        raise ValueError("Incomplete NBS sheet")
    seen = set()
    for row in rows:
        if row.get("date") != DAY or row.get("base") != "EUR":
            raise ValueError("Unexpected date or base")
        quote = row.get("quote")
        rate = row.get("rate")
        low, high = (10, 1000) if quote == "RSD" else (0.1, 10)
        if (quote not in QUOTES or quote in seen or type(rate) not in (int, float)
                or not math.isfinite(rate) or not low <= rate <= high):
            raise ValueError("Unexpected currency or quote")
        seen.add(quote)


if __name__ == "__main__":
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(urllib.request.Request(URL, headers={"Accept": "application/json"}), timeout=12) as res:
            if res.status != 200 or res.headers.get_content_type() != "application/json":
                raise ValueError("Unexpected response")
            body = res.read(8193)
    except urllib.error.HTTPError as error:
        if error.code < 500 and error.code not in (403, 408, 429):
            raise
        print(f"::warning::SKIP live NBS check, HTTP {error.code}")
        sys.exit(0)
    except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
        print("::warning::SKIP live NBS check, network unavailable", type(error).__name__)
        sys.exit(0)
    if len(body) > 8192:
        raise ValueError("Oversized response")
    check(json.loads(body))
    print("PASS live NBS via Frankfurter, 4 EUR quotes for", DAY)
