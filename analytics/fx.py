"""
FX Normalization Engine for Indonesian Listed Issuers (IDX).

Critical IDX Domain Rule:
Many Indonesian coal, oil & gas, and metals issuers (e.g., ADRO, ITMG, INCO, MEDC)
report financial statements in USD while IDX share prices and market capitalization
are denominated in IDR. Dividing IDR market cap directly by USD earnings/equity
corrupts valuation multiples by ~16,000x.

This module enforces explicit period-average FX translation for flow metrics
(Income Statement / Cash Flow) and period-end spot FX translation for stock metrics
(Balance Sheet). Missing FX rates strictly propagate None with reason `MISSING_FX_RATE`.
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from typing import Literal

RateKind = Literal["flow", "stock"]


@dataclass(frozen=True)
class FxConversionResult:
    value: float | None
    rate_used: float | None
    target_currency: str
    note: str | None = None


def lookup_fx_rate(
    conn: sqlite3.Connection,
    base_currency: str,
    quote_currency: str,
    as_of_date: str,
    rate_kind: RateKind,
    reporting_frequency: str = "annual",
) -> tuple[float | None, str | None]:
    """
    Resolve an FX conversion factor `1 base_currency = rate quote_currency`.
    Supports both direct pairs (USD->IDR) and inverse pairs (IDR->USD).
    """
    base = base_currency.upper()
    quote = quote_currency.upper()
    if base == quote:
        return 1.0, "native_currency"

    if rate_kind == "stock":
        preferred_types = ("spot_close",)
    elif reporting_frequency == "quarterly":
        preferred_types = ("period_avg_quarterly", "period_avg_annual", "spot_close")
    else:
        preferred_types = ("period_avg_annual", "period_avg_quarterly", "spot_close")

    for rtype in preferred_types:
        row = conn.execute(
            """
            SELECT rate_value, rate_date FROM fx_rates
            WHERE base_currency = ? AND quote_currency = ? AND rate_type = ? AND rate_date <= ?
            ORDER BY rate_date DESC
            LIMIT 1
            """,
            (base, quote, rtype, as_of_date),
        ).fetchone()
        if row and row[0] and row[0] > 0:
            return float(row[0]), f"fx_{rtype}:{row[1]}"

        inv = conn.execute(
            """
            SELECT rate_value, rate_date FROM fx_rates
            WHERE base_currency = ? AND quote_currency = ? AND rate_type = ? AND rate_date <= ?
            ORDER BY rate_date DESC
            LIMIT 1
            """,
            (quote, base, rtype, as_of_date),
        ).fetchone()
        if inv and inv[0] and inv[0] > 0:
            return 1.0 / float(inv[0]), f"fx_inv_{rtype}:{inv[1]}"

    return None, f"MISSING_FX_RATE:{base}/{quote}@{as_of_date}"


def convert_monetary_value(
    value: float | None,
    source_currency: str,
    target_currency: str,
    fx_rate: float | None,
) -> FxConversionResult:
    if value is None:
        return FxConversionResult(value=None, rate_used=None, target_currency=target_currency, note="MISSING_VALUE")
    src = source_currency.upper()
    tgt = target_currency.upper()
    if src == tgt:
        return FxConversionResult(value=value, rate_used=1.0, target_currency=tgt, note=None)
    if fx_rate is None or fx_rate <= 0:
        return FxConversionResult(
            value=None,
            rate_used=None,
            target_currency=tgt,
            note=f"MISSING_FX_RATE:{src}/{tgt}",
        )
    return FxConversionResult(value=value * fx_rate, rate_used=fx_rate, target_currency=tgt, note=None)
