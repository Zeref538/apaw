# Why the live forecasts trail the backtest, and one attempt to close the gap

Diagnosis and rules written 2026-12-23, **before** any candidate was run.

## Diagnosis

Scored live forecasts: issue dates 2026-08-09 to 2026-12-11, 115 dates, 6,669 rows.

**The main cause is a leak in the backtest, not a fault in the live loop.** `eval/backtest.py` learns each row's label right after predicting it. The next row is the same dam, the same day, one horizon longer, so the forest has just been taught almost the answer. It also learns labels up to 7 days before they exist. The live loop learns a label only when the day arrives.

Same committed data, seed 7, ratio of MAE to persistence (below 1 beats it):

| n=8,715 rows | +1d | +2d | +3d | +4d | +5d | +6d | +7d |
|---|---|---|---|---|---|---|---|
| Backtest as written | 0.941 | 0.607 | 0.470 | 0.399 | 0.321 | 0.310 | 0.298 |
| Labels learned only once landed | 1.042 | 0.896 | 0.870 | 0.862 | 0.859 | 0.863 | 0.874 |
| Real live forecasts (n=6,669) | 0.982 | 0.862 | 0.851 | 0.883 | 0.867 | 0.884 | 0.884 |

`eval/experiment.py` uses the same learn order, so its dev and holdout ratios (0.615 and 0.617) carry the same leak.

Other causes checked, on rows landed by 2026-10-31 (n=4,626), pooled ratio over +1 to +7:

| Test | Pooled ratio |
|---|---|
| Live forecasts as issued | 0.860 |
| Replay of the live loop with the features as served | 0.843 |
| Same, without any future-rain input | 0.851 |
| Replay with observed rain in place of the served forecast | 0.828 |

- **(a) Rain source:** a small effect. Even observed rain in place of the forecast moves the pooled ratio by under 2%. Training on archived rain forecasts cannot close the gap, so none were downloaded. Separately: `data/fetch_rain_forecast.py` is not called by the daily loop, and `data/rain_forecast.csv` ends 2026-08-16.
- **(b) Early weeks:** not the problem. August was the best early month (0.72), October the worst (1.22, when levels moved little). By dam, over all live rows: La Mesa 1.50 and Ambuklao 1.35 lose to persistence, Pantabangan 0.44 and Angat 0.62 win clearly.
- **(c) Different code:** yes, the learn order above.
- **(d) Lost model state:** `eval/metrics.json` shows the backtest (the rebuild path) re-running on most days from 2026-11-10, so the state was rebuilt from history often. A rebuild uses only labels already observed, so it does not leak into the live numbers.

## Candidates (three, no more)

All multiply the issued change by a weight w in [0, 1]. w=0 is persistence.

1. **A: one weight per horizon**, the value on a 0.05 grid with the lowest total absolute error over every earlier forecast whose target date is on or before the issue date. w=1 until 30 such rows exist.
2. **B: one weight per dam**, the same rule, grouped by dam.
3. **C (control): w=0.5**, a plain mean of forest and persistence.

## Dates

- **Choose** on issue dates 2026-08-09 to 2026-10-31, rows landed by 2026-10-31.
- **Holdout:** issue dates from 2026-11-01 with a landed actual. Scored once, for the chosen candidate only. 216 to 306 rows per horizon.
- Already seen before this file was written: the unmodified live model's monthly and per-horizon scores on the holdout dates. No candidate has been run on them.

## Win rule

The chosen candidate is the one with the lowest mean pooled ratio on the choose rows. It ships only if, on the holdout:

- its pooled ratio over +1 to +7, as the mean of 3 seeds (1, 2, 3), is at least 5% lower than that of the forecasts really issued on the same rows;
- the 95% interval of the difference, from a bootstrap over issue dates (2,000 draws), is above zero;
- no horizon is worse by more than 2%;
- the same three hold when the weight is applied to the issued forecasts themselves.

The seeds come from a replay of the live loop: warm up on history before 2026-08-09, then predict from the features stored in the ledger, learning each label only once it lands.

## Results

Run once on 2026-12-23. Script: `eval/attempt_live.py`.

**Nothing won. No candidate is in the live path.**

Choose rows (n=4,626), pooled ratio, mean of 3 seeds (replay without a weight: 0.840; issued: 0.860):

| Candidate | 3 seeds | Applied to issued forecasts |
|---|---|---|
| A: weight per horizon | 0.822 | 0.851 |
| B: weight per dam | 0.775 | 0.798 |
| C: w=0.5 | 0.862 | 0.887 |

B was chosen. Holdout (n=1,791, 35 issue dates), scored once:

| | Issued | B | Better by | 95% interval of ratio difference |
|---|---|---|---|---|
| Mean of 3 seeds | 0.979 | 0.943 (seeds 0.949, 0.916, 0.965) | 3.6% | -0.008 to 0.077 |
| Weight on issued forecasts | 0.979 | 0.929 | 5.0% | 0.019 to 0.076 |

B was ahead at all 7 horizons in both rows, but the 3-seed test misses the 5% bar and its interval includes zero. By the rule it does not ship, and the bar is not moved. The holdout is now spent for these candidates; a fresh try needs dates after 2026-12-11.

The same replay without a weight scored 0.9995 on the holdout (2% worse than issued, interval -0.059 to 0.014), so a replay is not an exact copy of what was served.

## The backtest fix

`eval/backtest.py` now learns a label only once its target date has arrived, and `tests/test_backtest.py` fails on the old code. This is a bug fix, not a candidate. It does change the learn order of a state rebuilt from history, which now matches the live loop's; whether that moves live accuracy is not measured.

Rebuild measured on a laptop, 8,715 rows: 65 s, 5.5 GB peak memory, 410 MB state file.
