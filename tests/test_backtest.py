"""The backtest must not learn a label before its target date."""

import pandas as pd

from eval.backtest import run


def _table(later_delta: float) -> pd.DataFrame:
    rows = []
    for i, day in enumerate(pd.date_range("2026-01-01", periods=12)):
        for h in (1, 2, 3):
            # Labels landing after 2026-01-08 are the ones we change.
            landed = day + pd.Timedelta(days=h) <= pd.Timestamp("2026-01-08")
            rows.append({"date": day, "dam": "Angat", "horizon": h,
                         "rwl_m": 200.0 + i, "dev_24h_m": 1.0,
                         "target_delta": float(h) if landed else later_delta})
    return pd.DataFrame(rows)


def test_prediction_ignores_labels_that_have_not_landed():
    a, b = run(_table(1.0)), run(_table(50.0))
    early = a["date"] <= pd.Timestamp("2026-01-08")
    assert a.loc[early, "model"].tolist() == b.loc[early, "model"].tolist()
    assert a["model"].tolist() != b["model"].tolist()
