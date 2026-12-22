"""The candidates in docs/ATTEMPT_LIVE.md: shrink live forecasts toward "no change".

    uv run python eval/attempt_live.py [replays.csv]

Without the file it replays the live loop for seeds 1-3 and writes it (slow, and
several GB of memory); with it, it only scores.
"""

from __future__ import annotations

import heapq
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "data")]
from build_table import build  # noqa: E402
import model.online as mo  # noqa: E402
from river import forest  # noqa: E402

START = pd.Timestamp("2026-08-09")   # first live issue date
CUT = pd.Timestamp("2026-10-31")     # choose up to here, holdout after
GRID = np.linspace(0, 1, 21)
KEY = ["date", "dam", "horizon"]


def live() -> pd.DataFrame:
    """The forecasts really issued, with their actuals."""
    e = pd.read_csv(ROOT / "eval" / "error_log.csv", parse_dates=["issue_date"])
    e = e.rename(columns={"issue_date": "date", "pred_delta": "pred",
                          "actual_delta": "actual"})
    return e[KEY + ["pred", "actual"]].sort_values(KEY).reset_index(drop=True)


def replay(seed: int) -> pd.DataFrame:
    """Warm up on earlier history, then predict from the ledger's features."""
    mo.new_estimator = lambda: forest.AMFRegressor(
        n_estimators=50, use_aggregation=False, seed=seed)
    m = mo.Nowcaster()
    t = build()
    t = t[t["target_delta"].notna() & (t["date"] < START)]
    rows = [(r["date"], r["dam"], int(r["horizon"]),
             m.raw_features(r, int(r["horizon"])), float(r["target_delta"]))
            for r in t.to_dict("records")]
    actual = {(r.date, r.dam, r.horizon): r.actual for r in live().itertuples()}
    led = pd.read_csv(ROOT / "eval" / "predictions.csv",
                      parse_dates=["issue_date"])
    for r in led.itertuples():
        key = (r.issue_date, r.dam, r.horizon)
        if key in actual:
            rows.append((*key, json.loads(r.features), actual[key]))
    pending: list = []
    out = []
    for n, (date, dam, h, feats, y) in enumerate(sorted(rows, key=lambda r: r[:3])):
        while pending and pending[0][0] <= date:
            _, _, f, d, a = heapq.heappop(pending)
            m.learn(f, d, a)
        if date >= START:
            out.append((date, dam, h, m.predict(feats, dam), y))
        heapq.heappush(pending, (date + pd.Timedelta(days=h), n, feats, dam, y))
    return pd.DataFrame(out, columns=KEY + ["pred", "actual"])


def landed(o: pd.DataFrame) -> pd.Series:
    return o["date"] + pd.to_timedelta(o["horizon"], unit="D")


def weigh(o: pd.DataFrame, by: str) -> pd.DataFrame:
    """Best weight per group, from forecasts that had landed by the issue date."""
    target, w = landed(o), np.ones(len(o))
    for _, g in o.groupby(by):
        for date, now in g.groupby("date"):
            past = g[target[g.index] <= date]
            if len(past) >= 30:
                loss = np.abs(np.outer(GRID, past["pred"]) - past["actual"].values)
                w[now.index] = GRID[loss.sum(1).argmin()]
    return o.assign(pred=w * o["pred"])


CANDS = {"A per horizon": lambda o: weigh(o, "horizon"),
         "B per dam": lambda o: weigh(o, "dam"),
         "C half": lambda o: o.assign(pred=0.5 * o["pred"])}


def ratio(o: pd.DataFrame) -> float:
    return (o["pred"] - o["actual"]).abs().sum() / o["actual"].abs().sum()


def holdout(name: str, cands: list, base: pd.DataFrame) -> None:
    after = base["date"] > CUT
    b = base[after]
    d = pd.DataFrame({"date": b["date"], "h": b["horizon"], "p": b["actual"].abs(),
                      "live": (b["pred"] - b["actual"]).abs()})
    cc = [f"c{i}" for i in range(len(cands))]
    for col, c in zip(cc, cands):
        assert (c[KEY] == base[KEY]).all().all()
        d[col] = (c["pred"] - c["actual"]).abs()[after]
    g = d.groupby("h")[["p", "live"] + cc].sum()
    s = g.sum()
    print(f"\n{name}: n={len(d)} live {s['live'] / s['p']:.4f} "
          f"candidate {(s[cc] / s['p']).mean():.4f}")
    print(pd.DataFrame({"n": d["h"].value_counts().sort_index(),
                        "live": g["live"] / g["p"],
                        "candidate": g[cc].mean(axis=1) / g["p"]}).round(3))
    by = d.groupby("date")[["p", "live"] + cc].sum().values
    rng = np.random.default_rng(0)
    diffs = []
    for _ in range(2000):
        x = by[rng.integers(0, len(by), len(by))].sum(0)
        diffs.append((x[1] - x[2:].mean()) / x[0])
    print("live - candidate, 95% interval",
          np.percentile(diffs, [2.5, 97.5]).round(4).tolist())


def main(path: str = "replays.csv") -> None:
    base = live()
    if not Path(path).exists():
        pd.concat([replay(s).assign(seed=s) for s in (1, 2, 3)]).to_csv(path, index=False)
    rp = pd.read_csv(path, parse_dates=["date"])
    reps = [rp[rp["seed"] == s][base.columns].sort_values(KEY).reset_index(drop=True)
            for s in (1, 2, 3)]

    def choose(o):
        return ratio(o[(o["date"] <= CUT) & (landed(o) <= CUT)])

    print(f"choose rows: issued {choose(base):.3f}")
    means = {}
    for name, f in CANDS.items():
        means[name] = np.mean([choose(f(r)) for r in reps])
        print(f"{name}: seeds {means[name]:.3f}, on issued {choose(f(base)):.3f}")
    best = CANDS[min(means, key=means.get)]
    holdout("HOLDOUT, 3 seeds", [best(r) for r in reps], base)
    holdout("HOLDOUT, on issued", [best(base)], base)


if __name__ == "__main__":
    main(*sys.argv[1:])
