---
title: Front page
updated: 2026-12-17
verified_against: 86febf251428a95be3ea366115cf50e0518a4ccb
related:
  - scripts/templates/index.mjs
  - scripts/templates/layout.mjs
  - src/js/site.js
  - src/styles/site.css
  - scripts/programs.mjs
  - scripts/build.mjs
  - scripts/test.mjs
  - assets/programs/manifest.json
  - content/site.config.json
---

# Front page

On 17 December 2026 Rob asked for the two programs to be shown prominently when a guest loads the URL, each one a way into the site, and for the envelope to be made smaller and moved to the lower right-hand corner as a hover-and-click control.

## What a guest gets

- `/` opens on the front page. The pre-wedding dinner invitation and the wedding program sit side by side from 760px wide and are stacked below that.
- Each program is one link into the site (`a.program-link`, `data-action="enter"`). Under the artwork are its title and date, a worded "Enter the website" cue, and a "Read as text" `<details>`.
- The envelope (`a#entry-envelope`) floats in the lower right-hand corner from 1200px wide. Below that it sits at the right of an opaque bar pinned to the foot of the screen (`.entry-dock`), and the page scrolls under the bar.
- Hover (only where the device can hover) or keyboard focus sets `--open: 1` on the envelope, which folds the flap back and lifts the invitation. A click enters the site.
- The opened-invitation stage is gone. The invitation is read in the site: the keepsake (from 1256px wide), "View the invitation" in the hero, and "Invitation" in the menu.
- The bar at the top keeps "Skip to the wedding details", and RSVP once responses are live.

## How the views work

- `body[data-entry-state]` is `inline` until `site.js` runs, then `landing`, `site` or `dialog`.
- `body[data-start]` says where a page starts: `landing` on `/`, `site` on `/celebration.html`.
- Entering the site pushes a history entry (`{ rn: 'site' }`). Back returns to the programs, Forward re-enters, and a reload stays where the guest was. Nothing is kept in `sessionStorage` any more.
- A fragment that names an element on the page (`/#details`) opens the site. `/?envelope=1` forces the front page.
- Without JavaScript the programs sit at the top of the page, above the site. The top bar and the envelope are hidden.
- `site.js` measures the header (`--header-h`) and the envelope (`sizeEnvelopeCard()`) as it starts. It is the last thing in the body and is not deferred (`scripts/templates/layout.mjs`), so every browser holds it until the stylesheets have loaded.

## Layout

- The programs share one height, `--ph`, set in `src/styles/site.css` under "Front page". It is the height left on the screen, capped at 800px and by the width of the row.
- On a short screen `--ph` lets the "Read as text" line fall below the fold before it shrinks the programs under 500px. It never goes under 400px; past that the page scrolls.
- From 760px wide and under 790px tall, the date line is hidden to give its room to the programs.
- The build writes `dist/styles/programs.css` from `assets/programs/manifest.json`. It holds each program's width-to-height ratio (`--ratio`) and their sum (`--ratio-sum`). The site's content security policy allows only same-origin stylesheets, so the ratios cannot be inline styles.

## Changing a program

1. Replace the PDF in `assets/programs/`. Both are one page, a full-page image with no text layer.
2. Run `npm run programs`. It needs `pdftoppm` (poppler-utils) and `ffmpeg`. It writes the WebP and JPEG renditions into `src/img/programs/` and updates `assets/programs/manifest.json`.
3. Update the program's entry in `programs.items` in `content/site.config.json`: `title`, `date`, `alt`, and `transcript` (the text version). The build fails without them.
4. Setting `programs.enabled` to false takes both programs off the front page and leaves the envelope on its own in the middle.

## Gotchas

- `programs.approval.state` is `draft`. The captions, alternative text and text versions were written from the artwork and wait for the owners. Do not approve them on the owners' behalf.
- The wedding program's text version lists a 2:00 p.m. buffet. The Details test that guards against the superseded 2:00 and 4:00 start times leaves the program text versions out of its search for that reason.
- The wedding program calls the ceremony venue "St. Francis on the Point Church, at the Chapel"; the site says "Saint Francis Chapel". The artwork is shown as supplied. Nobody has ruled on which is right.
- Do not put `defer`, `async` or `type="module"` on `site.js`. Safari runs a deferred script before the stylesheets have loaded ([WebKit bug 209261](https://bugs.webkit.org/show_bug.cgi?id=209261)). While `site.js` was deferred, about one first visit in three in WebKit 26 and 27 measured an unstyled page: the bar at the top of the front page and the site header came out 240px tall, and the invitation sat above the corner envelope. A reload put it right. The script had been deferred since the site was rebuilt in September 2026. `npm test` guards the script tag. This was measured in Playwright's WebKit builds; no iPhone or Mac was available to confirm it on a device.
- `--header-h` is the header's own minimum height and the height of the bar at the top of the front page. So `setHeaderHeight()` removes the property before it measures, and does nothing while the header is hidden with the site (on the front page). Without the first, every resize made the header 1px taller. Without the second, a resize on the front page set it to 0: the bar shrank from 69px to 45px, and the site header was 45px tall instead of 70px once the guest entered. Both were in every browser.
- A phone's browser sends a resize when its toolbar hides or shows as the page scrolls, so on a phone a resize is an everyday event. With the programs the front page is 1340px to 1659px tall at phone widths, so it scrolls on a phone; before, it fitted the screen of an iPhone 14 and a 15 Pro Max and scrolled only on an iPhone SE. `npm test` runs `site.js` against a stand-in for the header to guard both measurements. The resize was sent from the test browsers; it was not confirmed on a phone.
- From 900 to about 925px wide the menu wraps onto a second row once the web font is in, and the header is 94px tall. If `site.js` measures before the web font arrives, `--header-h` stays at 69px until the next resize, and a link to a section stops 24px higher than it should (the section's heading still shows). At 912px wide Firefox did this on nearly every load, and Chromium and WebKit on some. It was the same while `site.js` was deferred. It is not fixed.
- Before `site.js` runs, the browser paints the site and not the front page, because the script is what shows the front page. On a slow connection the script waits behind the Our Story preloads, so the site can show for a few seconds first. The old envelope page behaved the same way. Rob asked for the preloads to be left alone.
- Since `site.js` stopped being deferred, Chromium fetches it ahead of five images further down the page instead of after them. Throttled to fast 3G at 1440px wide, the front page took over at 6.3 seconds instead of 11.2, those images arrived about 0.7 seconds later, and the page finished loading at the same time (11.6 seconds), with the same requests and bytes. This was measured in Chromium only, with the DevTools throttle and a local server.
- To time a page load, use a server that sends the live site's `Cache-Control: max-age=600`. `scripts/serve.mjs` sends `no-store`. With that header and the DevTools network throttle, Chromium downloads the three stylesheets twice on a page where `site.js` is not deferred, which adds about 62 kB and makes the load look slower than it is. With the live header it downloads them once.
- `npm run proofs` and `npm run audit` still script the old flow (click `#seal`, then "Continue to the website") and fail at that first click. Neither is part of CI. The images in `docs/proofs/` and `docs/evidence/` still show the old envelope page.
