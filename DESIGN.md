# APAW design

Covers the dashboard (`web/index.html`, `apaw.css`, `apaw.js`). The case study
keeps the design shared by all the portfolio case studies.

## The idea

Nine dams stand side by side as columns of water, lined up on one shared "Full"
line. The question "how close is it?" is answered by looking, before reading.
The scale is metres below full, so dams at very different heights compare
fairly.

## Rules

- **Order:** dams, notice, the picked dam's week, flood watch, learning curve,
  wins and losses, footer. Bands alternate between page and band colour.
- **The notice stays.** "Not an official warning" sits right under the dams at
  full width. Never shrink it, hide it or make it closable.
- **Orange means over the full line.** It is not used for decoration.
- **Status is never colour alone.** Every status has an icon and a word.
- **Missing days stay missing.** A line breaks where readings are more than
  three days apart. Never join the ends.
- **Wins and losses share one scale.** A losing bar must look as big as a
  winning bar of the same size.
- **Numbers come from `web/data/`.** Never type a score into the page.
- **Motion:** the water rises once on load and its surface settles, then the
  page is still. With reduced motion on, it is
  already there.
- **Footer** links to the portfolio.

Colours and fonts: `design-system/apaw/MASTER.md`.
