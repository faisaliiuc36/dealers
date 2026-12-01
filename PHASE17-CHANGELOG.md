# Phase 17 – dark mode: bottom nav + order dialog

- **Bottom tab bar (phones)** used `bg-white/95`, which the dark theme never re-coloured, so it stayed white. It now follows the theme
  (surface colour, themed top border/shadow, muted inactive labels, teal active pill).
- **New order / Direct sale dialog** hard-coded light borders (`#e9edf5`, `#eef1f6`, `#d6dcea`). Product rows, list borders, quantity stepper,
  Discount/VAT fields, summary text, walk-in toggle and Add buttons now use the same tokens as the other dialogs; header size matches them (16px / 800).
- All changes are in `css/theme-dash.css` (loaded last). `sw.js` cache bumped to v53.
