# CurrencyLens design

Currency research first: the selected currency pair and its historical chart dominate the main panel, with the market watchlist alongside. Conversion and saved history follow. The page is a research workstation for reference-rate analysis, not a trading application.

## Visual language

- Light green-tinted neutral workspace (`#f3f6f4`); white panels with quiet borders (`#dce6df`).
- Dark forest navigation (`#153b31`); primary controls and chart stroke use restrained teal (`#126b54`, `#0b826c`).
- Text `#152923`; secondary `#53685f`. Positive and negative values use distinct green and red with signs and arrow icons as redundant visual cues.
- System sans-serif typography, compact data labels, tabular numerals. Page heading uses tight tracking; numeric rate has visual priority.
- Panel corner radius 14px; form controls 7–8px. Minimal shadows and consistent gaps. Icons use Lucide.

## Interaction and layout

- At desktop sizes, a wide research panel sits left and the watchlist sits right. On smaller screens the chart, watchlist, converter and history become a vertical sequence.
- Currency selection, range switching, swapping, CSV download, watchlist management and local conversion saving are actual controls.
- Date-based charts use a linear time scale and show original observations; no synthetic interpolation or smoothed market claims.
- Market data displays source attribution, reference dates and cached/error states. User input retains visible focus rings, accessible labels and reduced-motion support.
- Empty history invites an actual save action; no invented records or claims.
