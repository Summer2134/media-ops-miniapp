#!/usr/bin/env python3
"""Fetch live Epic Games 100% freebies + Steam Top Specials (RUB) into deals.json for MediaOps Studio Mini App."""
from __future__ import annotations

import datetime
import json
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
ROOT = Path(__file__).resolve().parent.parent


def fetch_epic_free() -> list[dict]:
    url = "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=ru&country=RU&allowCountries=RU"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        data = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8"))
        elems = (((data.get("data") or {}).get("Catalog") or {}).get("searchStore") or {}).get("elements") or []
    except Exception:
        return []

    out: list[dict] = []
    for el in elems:
        title = str(el.get("title") or "").strip()
        if not title or "mystery game" in title.lower():
            continue
        price = (el.get("price") or {}).get("totalPrice") or {}
        disc = int(price.get("discountPrice") or 0)
        orig = int(price.get("originalPrice") or 0)
        promos = el.get("promotions") or {}
        active = promos.get("promotionalOffers") or []
        if disc == 0 and (orig > 0 or active):
            slug = str(el.get("productSlug") or el.get("urlSlug") or "").strip().split("/")[0]
            if not slug:
                mappings = (el.get("catalogNs") or {}).get("mappings") or []
                if mappings and isinstance(mappings[0], dict):
                    slug = str(mappings[0].get("pageSlug") or "").strip()
            link = f"https://store.epicgames.com/ru/p/{slug}" if slug else "https://store.epicgames.com/ru/free-games"
            until = ""
            if active and isinstance(active[0], dict):
                offers = active[0].get("promotionalOffers") or []
                if offers and offers[0].get("endDate"):
                    until = str(offers[0]["endDate"])[:10]
            out.append({"title": title, "url": link, "until": until})
    return out[:4]


def fetch_steam_deals(limit: int = 6) -> list[dict]:
    url = "https://store.steampowered.com/api/featuredcategories?cc=RU&l=russian"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        data = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8"))
        items = (data.get("specials") or {}).get("items") or []
    except Exception:
        return []

    out: list[dict] = []
    seen: set[int] = set()
    for it in items:
        appid = int(it.get("id") or 0)
        disc = int(it.get("discount_percent") or 0)
        name = str(it.get("name") or "").strip()
        if not appid or appid in seen or not name or disc < 35:
            continue
        seen.add(appid)
        out.append(
            {
                "name": name,
                "discount": disc,
                "final_rub": int(it.get("final_price") or 0) // 100,
                "orig_rub": int(it.get("original_price") or 0) // 100,
                "url": f"https://store.steampowered.com/app/{appid}/",
            }
        )
    out.sort(key=lambda x: x["discount"], reverse=True)
    return out[:limit]


def main() -> int:
    msk = datetime.timezone(datetime.timedelta(hours=3))
    now_str = datetime.datetime.now(msk).strftime("%d.%m %H:%M МСК")
    payload = {
        "updated_msk": now_str,
        "epic": fetch_epic_free(),
        "steam": fetch_steam_deals(6),
    }
    out_path = ROOT / "deals.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path}: {len(payload['epic'])} epic, {len(payload['steam'])} steam ({now_str})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
