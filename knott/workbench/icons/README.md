# Workbench icons

The workbench uses local SVG masks, with no fonts, remote requests or icon runtime. CSS supplies the current text colour.

## Font Awesome icons

All SVGs here except `sun.svg` are unmodified **Font Awesome Free 6.7.2**, by Fonticons, Inc., under **CC BY 4.0**. Their embedded attribution comments are retained. See `LICENSE.txt` and [the official free license](https://fontawesome.com/license/free).

The following additions use the same pinned release and solid icon family:

| File | Use | Original source |
| --- | --- | --- |
| `gear.svg` | Appearance | [6.7.2 / gear.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/gear.svg) |
| `sliders.svg` | Presentation | [6.7.2 / sliders.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/sliders.svg) |
| `cloud-arrow-up.svg` | Publishing | [6.7.2 / cloud-arrow-up.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/cloud-arrow-up.svg) |

## Original sun

`sun.svg` is original geometry created for Knott: a circular disc with eight separate rays. It replaces the previous Font Awesome sun silhouette so the light-mode control is distinct from Appearance's gear. It is not a modified Font Awesome icon. Its separate **MIT** license is in `SUN-LICENSE.txt`.

To add an icon, place its SVG and relevant license here and declare its URL in `../styles/icons.css`.
