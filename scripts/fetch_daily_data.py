#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""머니노트 랩 — 매일 금융지표 수집 스크립트 (GitHub Actions 용)

무엇을 하나
    인증키 없이 공개 호출이 허용된 소스에서 한국 기준금리·소비자물가·원화 환율을 받아
    `data/daily-metrics.json` 한 파일로 정리한다. `dashboard.html` 이 이 파일을 읽어 화면을 그린다.

쓰는 소스 (모두 API 키·로그인 없음)
    1) Frankfurter API (유럽중앙은행 ECB 기준환율)  https://api.frankfurter.dev/
         · 원/달러, 원/100엔, 원/유로, 원/위안 — 일별 고시환율
    2) BIS SDMX API (국제결제은행)  https://stats.bis.org/api/v1/data/
         · WS_CBPOL  : 한국 기준금리(월말, 한국은행 기준금리)
         · WS_LONG_CPI: 한국 소비자물가 전년동월비(월)
    3) FRED CSV (미국 세인트루이스 연준, 키 없음)  https://fred.stlouisfed.org/graph/fredgraph.csv
         · DEXKOUS : 원/달러 (미 연준 H.10 고시) — 1)이 실패할 때만 쓰는 대체 소스
    4) 한국은행 공개 페이지 (키 없음)  https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643
         · 한국은행 「기준금리 추이」 표 — 2)의 WS_CBPOL 이 실패할 때만 쓰는 기준금리 대체 소스
    5) OECD SDMX API (키 없음)  https://sdmx.oecd.org/public/rest/data/
         · OECD.SDD.TPS DSD_PRICES@DF_PRICES_ALL 「KOR.M.N.CPI.PA._T.N.GY」
           — 2)의 WS_LONG_CPI 가 실패할 때만 쓰는 소비자물가 전년동월비 대체 소스

안전장치 (fail-safe)
    · 소스 하나가 실패해도 나머지 지표는 갱신한다(부분 성공).
    · 실패한 지표는 직전 정상값을 그대로 두고 status="stale" 로 표시한다(값을 지우지 않는다).
    · 모든 소스가 실패하면 기존 파일을 덮어쓰지 않는다 — 마지막 정상 JSON 이 그대로 남는다.
    · 파일은 임시 파일에 쓴 뒤 교체(os.replace)하므로 쓰기 도중 끊겨도 JSON 이 깨지지 않는다.

쓰는 법
    python3 scripts/fetch_daily_data.py --out data/daily-metrics.json
    python3 scripts/fetch_daily_data.py --out site/data/daily-metrics.json --verbose
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

KST = timezone(timedelta(hours=9))
USER_AGENT = (
    "MoneyNoteLabBot/1.0 (+https://moneynotelab.github.io/about.html; daily public data collector)"
)
SCHEMA_VERSION = 1



def _d(value) -> Decimal:
    return Decimal(str(value))


def rnd(value, places: int) -> float:
    """반올림(사람이 쓰는 round-half-up). float 부동소수 오차로 0.5 가 잘리는 것 방지."""
    q = Decimal(1).scaleb(-places)
    out = float(_d(value).quantize(q, rounding=ROUND_HALF_UP))
    return 0.0 if out == 0 else out  # -0.0 방지


def fetch_text(url: str, timeout: int = 30, retries: int = 3) -> str:
    last = None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"}
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                raw = res.read()
                if res.status != 200:
                    raise RuntimeError(f"HTTP {res.status}")
                charset = res.headers.get_content_charset() or "utf-8"
                return raw.decode(charset, errors="replace")
        except Exception as exc:  # noqa: BLE001 - 어떤 실패든 재시도 후 보고
            last = exc
            if attempt < retries:
                time.sleep(2 * attempt)
    raise RuntimeError(f"{url} 요청 실패: {last}")


def fetch_json(url: str, **kw) -> dict:
    text = fetch_text(url, **kw)
    return json.loads(text)


# ---------------------------------------------------------------------------
# 소스별 수집
# ---------------------------------------------------------------------------
def _cross(rates: dict) -> dict:
    """USD 기준 고시값을 원화 표시로 바꾼다."""
    usd_krw = _d(rates["KRW"])
    return {
        "usd_krw": rnd(usd_krw, 2),
        "jpy100_krw": rnd(usd_krw * 100 / _d(rates["JPY"]), 2),
        "eur_krw": rnd(usd_krw / _d(rates["EUR"]), 2),
        "cny_krw": rnd(usd_krw / _d(rates["CNY"]), 2),
    }


def fetch_fx(now: datetime) -> dict:
    """ECB 기준환율 — 원/달러·원/100엔·원/유로·원/위안 + 60일 시계열(스파크라인용)."""
    start = (now.date() - timedelta(days=90)).isoformat()
    series_raw = fetch_json(
        f"https://api.frankfurter.dev/v1/{start}..?base=USD&symbols=KRW,JPY,EUR,CNY"
    )
    days = sorted((series_raw.get("rates") or {}).items())
    days = [(d, row) for d, row in days if all(row.get(c) for c in ("KRW", "JPY", "EUR", "CNY"))]
    if not days:
        raise RuntimeError("ECB 시계열 값 없음")

    last_day, last_rates = days[-1]
    prev = None
    if len(days) >= 2:
        prev_day, prev_rates = days[-2]
        prev = {"day": prev_day, "values": _cross(prev_rates)}

    return {
        "as_of": last_day,
        "values": _cross(last_rates),
        "prev": prev,
        "history": [{"d": d, "v": rnd(row["KRW"], 2)} for d, row in days][-60:],
        "raw": last_rates,
    }


def fetch_fred_fx() -> dict:
    """FRED DEXKOUS — ECB 소스가 실패할 때만 쓰는 원/달러 대체값."""
    text = fetch_text("https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXKOUS")
    rows = list(csv.DictReader(io.StringIO(text)))
    series = []
    for row in rows:
        d = (row.get("observation_date") or "").strip()
        v = (row.get("DEXKOUS") or "").strip()
        if not d or v in ("", "."):
            continue
        try:
            series.append({"d": d, "v": rnd(v, 2)})
        except Exception:  # noqa: BLE001
            continue
    if not series:
        raise RuntimeError("FRED DEXKOUS 값 없음")
    prev = None
    if len(series) >= 2:
        prev = {"day": series[-2]["d"], "values": {"usd_krw": series[-2]["v"]}}
    return {"as_of": series[-1]["d"], "values": {"usd_krw": series[-1]["v"]},
            "prev": prev, "history": series[-60:], "raw": {}}


def _bis_series(flow: str, start_period: str, unit: str) -> list:
    """BIS SDMX CSV → [{d, v}]. unit 은 UNIT_MEASURE 코드(368=%, 771=전년동월비 %)."""
    url = (
        f"https://stats.bis.org/api/v1/data/{flow}/M.KR"
        f"?format=csv&startPeriod={start_period}"
    )
    text = fetch_text(url)
    rows = list(csv.DictReader(io.StringIO(text)))
    out = []
    for row in rows:
        if (row.get("UNIT_MEASURE") or "").strip() != unit:
            continue
        period = (row.get("TIME_PERIOD") or "").strip()
        value = (row.get("OBS_VALUE") or "").strip()
        if not period or value in ("", "-"):
            continue
        try:
            out.append({"d": period, "v": float(value)})
        except ValueError:
            continue
    out.sort(key=lambda r: r["d"])
    return out


def fetch_bis_base_rate(now: datetime) -> dict:
    """BIS WS_CBPOL — 한국은행 기준금리(월말 기준, %)."""
    start = (now.date() - timedelta(days=400)).strftime("%Y-%m")
    series = _bis_series("WS_CBPOL", start, "368")
    if not series:
        raise RuntimeError("BIS 기준금리 값 없음")
    return {"as_of": series[-1]["d"], "value": rnd(series[-1]["v"], 2),
            "prev": series[-2] if len(series) >= 2 else None,
            "history": series[-24:]}


def fetch_bis_cpi(now: datetime) -> dict:
    """BIS WS_LONG_CPI — 한국 소비자물가 전년동월비(%)."""
    start = (now.date() - timedelta(days=800)).strftime("%Y-%m")
    series = _bis_series("WS_LONG_CPI", start, "771")
    if not series:
        raise RuntimeError("BIS 소비자물가 값 없음")
    return {"as_of": series[-1]["d"], "value": rnd(series[-1]["v"], 1),
            "prev": series[-2] if len(series) >= 2 else None,
            "history": series[-24:]}


# --- BIS 장애(2026-12-24~ HTTP 503) 때 쓰는 공식 대체 소스 -------------------
BOK_BASE_RATE_URL = (
    "https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643"
)
OECD_CPI_URL = (
    "https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/"
    "KOR.M.N.CPI.PA._T.N.GY?startPeriod={start}&format=csvfilewithlabels"
)


def _bok_base_rate_changes() -> list:
    """한국은행 「기준금리 추이」 공개 표 → 변경 이력 [{'d': 'YYYY-MM-DD', 'v': 3.25}], 오래된 순."""
    text = fetch_text(BOK_BASE_RATE_URL, timeout=45)
    found = {}
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", text, flags=re.S | re.I):
        cells = [
            re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
            for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, flags=re.S | re.I)
        ]
        if len(cells) < 3:
            continue
        ym = re.fullmatch(r"(\d{4})", cells[0])
        md = re.fullmatch(r"(\d{1,2})\s*월\s*(\d{1,2})\s*일", cells[1])
        if not ym or not md:
            continue
        try:
            value = float(cells[2].replace(",", ""))
        except ValueError:
            continue
        found[f"{int(ym.group(1)):04d}-{int(md.group(1)):02d}-{int(md.group(2)):02d}"] = value
    changes = [{"d": d, "v": found[d]} for d in sorted(found)]
    if not changes:
        raise RuntimeError("한국은행 기준금리 표 파싱 결과 없음")
    return changes


def _month_ends(now: datetime, months: int) -> list:
    """이번 달(아직 끝나지 않음)은 빼고 최근 months 개월의 [(YYYY-MM, 말일)] 오름차순."""
    year, month = now.year, now.month
    out = []
    for _ in range(months):
        month -= 1
        if month == 0:
            year, month = year - 1, 12
        nxt = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        out.append((f"{year:04d}-{month:02d}", nxt - timedelta(days=1)))
    out.reverse()
    return out


def fetch_bok_base_rate(now: datetime) -> dict:
    """한국은행 「기준금리 추이」 공개 페이지 — BIS WS_CBPOL 실패 때 쓰는 기준금리 대체값(월말 기준, %).

    BIS 월말 시리즈와 같은 모양으로 맞춘다: 각 달의 마지막 날까지 시행 중인 기준금리.
    """
    changes = _bok_base_rate_changes()
    series = []
    for label, end_day in _month_ends(now, 24):
        value = None
        for ch in changes:
            if ch["d"] <= end_day.isoformat():
                value = ch["v"]
            else:
                break
        if value is not None:
            series.append({"d": label, "v": value})
    if not series:
        raise RuntimeError("한국은행 기준금리 월별 값 없음")
    return {"as_of": series[-1]["d"], "value": rnd(series[-1]["v"], 2),
            "prev": series[-2] if len(series) >= 2 else None,
            "history": series[-24:],
            "source_id": "bok_base_rate",
            "note": "월말 기준, 한국은행 공개 기준금리 추이"}


def fetch_oecd_cpi(now: datetime) -> dict:
    """OECD SDMX — 한국 소비자물가 전년동월비(월, %). BIS WS_LONG_CPI 실패 때 쓰는 대체값."""
    start = (now.date() - timedelta(days=800)).strftime("%Y-%m")
    text = fetch_text(OECD_CPI_URL.format(start=start), timeout=45)
    found = {}
    for row in csv.DictReader(io.StringIO(text)):
        period = (row.get("TIME_PERIOD") or "").strip()
        value = (row.get("OBS_VALUE") or "").strip()
        if not re.fullmatch(r"\d{4}-\d{2}", period) or value in ("", "-"):
            continue
        try:
            found[period] = float(value)
        except ValueError:
            continue
    series = [{"d": d, "v": found[d]} for d in sorted(found)]
    if not series:
        raise RuntimeError("OECD 소비자물가 값 없음")
    return {"as_of": series[-1]["d"], "value": rnd(series[-1]["v"], 1),
            "prev": series[-2] if len(series) >= 2 else None,
            "history": series[-24:],
            "source_id": "oecd_cpi",
            "note": "전년동월비, OECD SDMX 집계"}


# ---------------------------------------------------------------------------
# 문서 조립
# ---------------------------------------------------------------------------
METRIC_SPECS = [
    # id, group, 라벨, 단위, 소수, 출처, 비고
    ("usd_krw", "fx", "원/달러", "원", 2, "ecb", "ECB 기준환율을 원화로 환산한 참고값"),
    ("jpy100_krw", "fx", "원/100엔", "원", 2, "ecb", "ECB 교차환율로 계산"),
    ("eur_krw", "fx", "원/유로", "원", 2, "ecb", "ECB 교차환율로 계산"),
    ("cny_krw", "fx", "원/위안", "원", 2, "ecb", "ECB 교차환율로 계산"),
    ("bok_base_rate", "rate", "한국은행 기준금리", "%", 2, "bis_cbpol", "월말 기준, 국제결제은행 집계"),
    ("kr_cpi_yoy", "price", "소비자물가 상승률", "%", 1, "bis_cpi", "전년동월비, 국제결제은행 집계"),
]


def _fmt(value, unit: str, decimals: int) -> str:
    if value is None:
        return "-"
    body = f"{value:,.{decimals}f}"
    return f"{body}{unit}" if unit == "%" else f"{body}{unit}"


def build_metrics(fresh: dict, existing: dict, now: datetime) -> list:
    """신선한 값 + 기존 값을 합쳐 metric 목록을 만든다. 실패 지표는 기존 값 유지(stale)."""
    old_metrics = {}
    for m in (existing or {}).get("metrics", []):
        if isinstance(m, dict) and m.get("id"):
            old_metrics[m["id"]] = m

    fx = (fresh.get("fx") or {})
    fx_alt = (fresh.get("fred") or {})
    fx_values = dict(fx.get("values") or {})
    fx_as_of = fx.get("as_of")
    fx_prev = fx.get("prev") or {}
    if not fx.get("values") and fx_alt.get("values"):
        fx_values = dict(fx_alt["values"])
        fx_as_of = fx_alt.get("as_of")
        fx_prev = fx_alt.get("prev") or {}

    rate = fresh.get("rate")
    cpi = fresh.get("cpi")

    metrics = []
    for mid, group, label, unit, decimals, source_id, note in METRIC_SPECS:
        value = None
        as_of = None
        prev = None
        status = "ok"
        # 대체 소스가 값을 내주면 그 출처 id·비고를 그대로 단다(BIS 성공 때는 METRIC_SPECS 값 유지)
        if group == "rate" and rate and rate.get("source_id"):
            source_id = rate["source_id"]
            note = rate.get("note") or note
        elif group == "price" and cpi and cpi.get("source_id"):
            source_id = cpi["source_id"]
            note = cpi.get("note") or note

        if group == "fx":
            if fx_values.get(mid) is not None:
                value = fx_values[mid]
                as_of = fx_as_of
                prev = (fx_prev.get("values") or {}).get(mid)
                if prev is not None:
                    prev = {"d": fx_prev.get("day"), "v": prev}
            elif fx_values:  # ECB 성공 + 교차환율 일부 없음
                value = None
                status = "unavailable"
        elif group == "rate":
            if rate:
                value, as_of, prev = rate["value"], rate["as_of"], rate.get("prev")
        elif group == "price":
            if cpi:
                value, as_of, prev = cpi["value"], cpi["as_of"], cpi.get("prev")

        metric = {
            "id": mid,
            "group": group,
            "label": label,
            "unit": unit,
            "decimals": decimals,
            "source_id": source_id,
            "note": note,
        }

        if value is None:
            carried = old_metrics.get(mid)
            if carried and carried.get("value") is not None and carried.get("status") in ("ok", "stale"):
                metric.update(
                    value=carried["value"],
                    as_of=carried.get("as_of"),
                    prev=carried.get("prev"),
                    status="stale",
                    stale_since=carried.get("updated_at") or carried.get("stale_since"),
                    updated_at=carried.get("updated_at") or carried.get("stale_since"),
                )
            else:
                metric.update(value=None, as_of=None, prev=None, status="unavailable",
                              updated_at=None)
        else:
            metric.update(value=value, as_of=as_of, prev=prev, status="ok",
                          updated_at=now.isoformat(timespec="seconds"))

        # 전일/전월 대비
        change = change_pct = None
        if metric["value"] is not None and metric.get("prev") is not None:
            try:
                pv = float(metric["prev"]["v"]) if isinstance(metric["prev"], dict) else float(metric["prev"])
                cv = float(metric["value"])
                if group in ("rate", "price"):
                    # 금리·물가는 화면에 보이는 자릿수끼리 빼서 표기 숫자와 차이가 어긍나지 않게 한다
                    pv = rnd(pv, decimals)
                    cv = rnd(cv, decimals)
                change = rnd(cv - pv, 2 if group in ("rate", "price") else decimals)
                if pv and group == "fx":  # 금리·물가는 %p 차이를 쓰고 비율 변화는 표시하지 않는다
                    change_pct = rnd((cv - pv) / pv * 100, 2)
            except (TypeError, ValueError, KeyError):
                change = change_pct = None
        metric["change"] = change
        metric["change_pct"] = change_pct
        metric["change_unit"] = "원" if group == "fx" else "%p"
        if isinstance(metric.get("prev"), dict):
            metric["prev_as_of"] = metric["prev"].get("d")
            metric["prev"] = metric["prev"].get("v")
        metric["display"] = _fmt(metric["value"], unit, decimals)
        metrics.append(metric)
    return metrics


SOURCE_REGISTRY = {
    "ecb": {
        "name": "유럽중앙은행(ECB) 기준환율 · Frankfurter API",
        "url": "https://api.frankfurter.dev/",
        "homepage": "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
        "license": "공개 API, 키 불필요",
    },
    "fred": {
        "name": "미국 연준 H.10 고시환율 · FRED",
        "url": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXKOUS",
        "homepage": "https://fred.stlouisfed.org/series/DEXKOUS",
        "license": "공개 CSV, 키 불필요",
    },
    "bis_cbpol": {
        "name": "국제결제은행(BIS) 중앙은행 정책금리 · 한국은행 기준금리",
        "url": "https://stats.bis.org/api/v1/data/WS_CBPOL/M.KR?format=csv",
        "homepage": "https://stats.bis.org/",
        "license": "공개 API, 키 불필요",
    },
    "bok_base_rate": {
        "name": "한국은행 기준금리 추이 · 한국은행 공개 페이지 (BIS 실패 시 대체)",
        "url": BOK_BASE_RATE_URL,
        "homepage": "https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643",
        "license": "공개 페이지, 키 불필요",
    },
    "bis_cpi": {
        "name": "국제결제은행(BIS) 소비자물가 · 한국",
        "url": "https://stats.bis.org/api/v1/data/WS_LONG_CPI/M.KR?format=csv",
        "homepage": "https://stats.bis.org/",
        "license": "공개 API, 키 불필요",
    },
    "oecd_cpi": {
        "name": "OECD 소비자물가 · 한국 전년동월비 (BIS 실패 시 대체)",
        "url": ("https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/"
                "KOR.M.N.CPI.PA._T.N.GY"),
        "homepage": "https://data-explorer.oecd.org/",
        "license": "공개 API, 키 불필요",
    },
}


def collect(existing: dict | None = None, now: datetime | None = None,
            fetchers: dict | None = None, verbose: bool = False) -> dict:
    """소스를 차례로 호출해 문서를 만든다. 개별 실패는 run.errors 에 남기고 계속한다."""
    now = now or datetime.now(KST)
    if now.tzinfo is None:
        now = now.replace(tzinfo=KST)
    fetchers = fetchers or {
        "fx": lambda: fetch_fx(now),
        "fred": fetch_fred_fx,
        "rate": lambda: fetch_bis_base_rate(now),
        "cpi": lambda: fetch_bis_cpi(now),
        "rate_alt": lambda: fetch_bok_base_rate(now),
        "cpi_alt": lambda: fetch_oecd_cpi(now),
    }

    fresh: dict = {}
    errors = []
    source_status = {}
    fallbacks = []

    def run_source(key, source_id):
        started = time.time()
        try:
            data = fetchers[key]()
            source_status[source_id] = {"status": "ok", "elapsed_ms": int((time.time() - started) * 1000)}
            if verbose:
                print(f"  · {source_id}: ok ({source_status[source_id]['elapsed_ms']}ms)")
            return data
        except Exception as exc:  # noqa: BLE001
            msg = f"{source_id}: {exc}"
            errors.append(msg)
            source_status[source_id] = {"status": "failed", "elapsed_ms": int((time.time() - started) * 1000),
                                        "error": str(exc)[:300]}
            print(f"::warning title=daily-metrics::{msg[:200]}")
            return None

    fresh["fx"] = run_source("fx", "ecb")
    if not fresh["fx"]:
        fresh["fred"] = run_source("fred", "fred")
    else:
        source_status["fred"] = {"status": "skipped", "elapsed_ms": 0}

    # BIS가 장애로 실패하면 공식 공개 대체 소스(한국은행 페이지·OECD SDMX)로 한 번 더 시도한다.
    # 대체 소스까지 성공하면 6개 지표 모두 새 값이므로 status 는 ok, 대신 run.fallbacks 에 남긴다.
    fresh["rate"] = run_source("rate", "bis_cbpol")
    if fresh["rate"]:
        source_status["bok_base_rate"] = {"status": "skipped", "elapsed_ms": 0}
    elif "rate_alt" in fetchers:
        fresh["rate"] = run_source("rate_alt", "bok_base_rate")
        if fresh["rate"]:
            fallbacks.append("bok_base_rate")

    fresh["cpi"] = run_source("cpi", "bis_cpi")
    if fresh["cpi"]:
        source_status["oecd_cpi"] = {"status": "skipped", "elapsed_ms": 0}
    elif "cpi_alt" in fetchers:
        fresh["cpi"] = run_source("cpi_alt", "oecd_cpi")
        if fresh["cpi"]:
            fallbacks.append("oecd_cpi")

    metrics = build_metrics(fresh, existing or {}, now)
    ok_count = sum(1 for m in metrics if m["status"] == "ok")
    stale_count = sum(1 for m in metrics if m["status"] == "stale")

    if ok_count == 0:
        status = "failed"
    elif stale_count or ok_count < len(metrics):
        status = "partial"
    else:
        status = "ok"

    sources = []
    for sid, meta in SOURCE_REGISTRY.items():
        if sid not in source_status:
            continue
        row = {"id": sid, **meta}
        row.update(source_status[sid])
        sources.append(row)

    history = {}
    if fresh.get("fx") and fresh["fx"].get("history"):
        history["usd_krw"] = fresh["fx"]["history"]
    elif existing and existing.get("history", {}).get("usd_krw"):
        history["usd_krw"] = existing["history"]["usd_krw"]

    doc = {
        "schema_version": SCHEMA_VERSION,
        "site": "머니노트 랩",
        "page": "https://moneynotelab.github.io/dashboard.html",
        "schedule": "매일 07:10 (한국시간)",
        "generated_at": now.isoformat(timespec="seconds"),
        "generated_at_utc": now.astimezone(timezone.utc).isoformat(timespec="seconds"),
        "run": {
            "status": status,
            "refreshed": ok_count,
            "stale": stale_count,
            "total": len(metrics),
            "fallbacks": fallbacks,
            "errors": errors,
        },
        "metrics": metrics,
        "history": history,
        "sources": sources,
        "disclaimer": (
            "공개 기관·국제기구 고시 값을 그대로 옮긴 참고용 지표입니다. "
            "국내 은행 고시 환율·실제 적용 금리와는 차이가 있을 수 있습니다."
        ),
    }
    doc["_changed"] = status != "failed"
    return doc


def write_doc(doc: dict, out_path: str) -> bool:
    """원자적 쓰기. 바뀐 내용이 없거나 이번 수집이 전부 실패했으면 쓰지 않는다. 쓴 경우 True."""
    doc = dict(doc)
    fresh = doc.pop("_changed", True)
    if not fresh:  # 모든 소스 실패 → 마지막 정상 JSON 보존
        return False
    payload = json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
    os.makedirs(os.path.dirname(os.path.abspath(out_path)) or ".", exist_ok=True)
    if os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as f:
            if f.read() == payload:
                return False
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(payload)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, out_path)
    return True


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="머니노트 랩 일일 금융지표 수집")
    parser.add_argument("--out", default="data/daily-metrics.json", help="출력 JSON 경로")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 결과만 출력")
    args = parser.parse_args(argv)

    existing = None
    if os.path.exists(args.out):
        try:
            with open(args.out, encoding="utf-8") as f:
                existing = json.load(f)
        except json.JSONDecodeError as exc:
            print(f"::warning title=daily-metrics::기존 JSON 읽기 실패 — 새로 만듭니다 ({exc})", file=sys.stderr)
            existing = None

    doc = collect(existing=existing, verbose=args.verbose)
    run = doc["run"]

    for m in doc["metrics"]:
        print(f"  {m['label']}: {m['display']}  ({m['as_of'] or '-'}, {m['status']})")

    if args.dry_run:
        print(json.dumps({k: v for k, v in doc.items() if k != "metrics"}, ensure_ascii=False, indent=2))
        return 0

    wrote = write_doc(doc, args.out)
    if run["status"] == "failed":
        message = "모든 소스 실패 — 기존 JSON을 유지했습니다"
        print(f"::warning title=daily-metrics::{message}")
        print(message)
        return 0
    print(("갱신 완료" if wrote else "변경 없음") + f" → {args.out} (status={run['status']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
