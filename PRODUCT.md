# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
People in Luzon who live downstream of a big dam and want to know, on a phone and often in heavy rain, whether it is filling. Second audience: hiring managers and engineers judging the forecasting work.

## Product Purpose
APAW reads the water level of nine Luzon dams from PAGASA's daily bulletin, forecasts it one to seven days ahead from the rain on each catchment, and says plainly how close each dam is to spilling. Success is a visitor who knows within seconds which dam is closest to full, and who can see how far to trust that.

## Positioning
The model learns from every new reading instead of being retrained, and the page publishes the forecasts it loses as well as the ones it wins against a simple "no change" guess.

## Operating Context
Data is rebuilt twice a day by GitHub Actions into `web/data/forecasts.json`; the page reads that file and nothing else.

## Capabilities and Constraints
- Nine dams, seven horizons, 22 river basins. Free services only.
- Plain and expert wording, light and dark, chosen by the visitor.
- `0.00` for a rule curve means "not defined", never zero metres.
- Scores are generated on every run: read them from the data, never write them into the page.
- Colours used in the charts are read from CSS variables, so a theme change redraws them.

## Brand Commitments
The name APAW, Filipino for "to overflow". The disclaimer "Not an official warning" stays visible. PAGASA and local disaster offices are the authorities.

## Evidence on Hand
`web/data/forecasts.json` (live levels, forecasts, scores, learning curve), `web/case-study.html`. No testimonials, users or press exist; do not invent any.

## Product Principles
- The dam closest to full comes first.
- Say what a number means before showing how it was made.
- Show the losses beside the wins.
- Never sound like an official warning.

## Accessibility & Inclusion
Readable outdoors on a phone, by keyboard, and without telling colours apart. Motion stops for visitors who ask for less.
