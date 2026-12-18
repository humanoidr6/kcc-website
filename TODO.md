# Roadmap / next sessions

State as of **16 Jul 2026** (evening). The site was overhauled with real centre content and
a light "ISRO-blue" theme; day-to-day planning notes from the Windows sessions live in
`tasks/` (see `tasks/hand_off.md`). This file is the top-level roadmap.

## Open

- [ ] **Confirm the FormSubmit.co activation email** was clicked (sent to
      humanoidr6@gmail.com on first real submission) — until then contact/suggestion
      mail silently won't deliver. Consider moving off a personal Gmail to an
      official KCC address once the college assigns one.
- [ ] **DESIGN.md rewrite** — it still documents the retired dark single-file design; the
      testing recipe section remains valid.
- [ ] Custom domain (e.g. a `cuchd.in` subdomain) — CNAME file + Pages settings.
- [ ] Hindi / Punjabi language toggle (long-standing wish-list item).
- [ ] **Live telemetry page** (`telemetry.html`, added 26 Sep 2026) relays through the
      *public* HiveMQ broker, topic `kcc-cu/node01-29e8ea47/#` — anyone who learns the topic
      can publish fake frames (the page range-checks and never renders them as HTML). If that
      matters, move to a private broker (HiveMQ Cloud / EMQX free tier) with a publish-only
      login on the ESP32 and a subscribe-only login in `assets/js/telemetry.js`.
      Firmware: `~/ESP32_LoRa_Receiver`, `~/kcc-mission-control/Teensy_Node_Firmware`;
      test without hardware: `~/kcc-mission-control/lora_scripts/fake_ground_station.py`
      or open `telemetry.html?demo`.

## Done

- [x] Single-file → multi-file split (`assets/css`, `assets/js`)
- [x] Content overhaul with real material: internship report + schedule pages, photo
      gallery with lightbox, team/leadership, news dispatches, mission roadmap, visitors
      wall, contact section (parallel Windows sessions, see `tasks/`)
- [x] Light ISRO-blue redesign; CUSAT/ground-station sections retired per centre direction
- [x] **Upcoming-passes panel with real predictions** — in-browser SGP4 (WGS-72, near-Earth)
      over Gharuan 30.77°N 76.57°E; live CelesTrak GP elements → 12 h localStorage cache →
      bundled fallback; verified against python-sgp4 (positions ≤1e-8 km) and Skyfield
      (49 passes, AOS/LOS ≤0.5 s, max-el ≤0.01°). LEO satellites only (no deep-space terms).
- [x] Print stylesheet (incl. fix: scroll-reveal sections were invisible in print)
- [x] SEO: robots.txt, sitemap.xml (all three pages), de-CUSAT'd meta/og descriptions,
      1200×630 `assets/og.jpg`, `color-scheme` meta matched to the light theme
- [x] Image optimization: ~25 MB → ~2.4 MB (group photo 5.4 MB→254 KB, certificate PNG→JPG
      3.9 MB→379 KB, etc.); references updated
- [x] Render-tested: desktop/mobile/print via headless Chrome; passes panel exercised on
      live-fetch, cached and offline (DNS-blackholed) element paths
- [x] `respond-basket.html` built (53-project BalloonSat basket) and news card link fixed;
      news grid pruned to real, correctly-linked cards (no more dead `#` links)
- [x] Removed ~3.8 MB of untracked PDF-extraction scratch (`basket-html.html`, `baskets.html`,
      72 page-image files) that had been committed and were being served live, unreferenced
- [x] Fixed stale `style.css?v=7` and leftover dark `color-scheme` meta on
      `respond-basket.html` / `internship-report.html` / `internship-schedule.html`
- [x] Mobile horizontal-overflow fixes (hero globe, brand/back-button wrap, grid
      `minmax()` clamping) and an unclosed-tag bug in `internship-schedule.html`
- [x] **Lighthouse re-audit (6 Aug 2026)** — converted all photo/gallery assets to
      resized WebP (5.6 MB &rarr; 1.6 MB total; the satellite icon alone was a
      701 KB PNG rendered at 60&times;60 px, now a 20 KB WebP), added
      `width`/`height` + `loading="lazy"` on below-the-fold images, fixed a
      copy-paste bug where the footer note/links inherited light-theme text
      colors on the dark footer, added `--saffron-ink` (an accessible-contrast
      orange) for saffron text on light backgrounds, fixed header/footer brand
      `aria-label`s to include their visible text, and added missing meta
      descriptions on the report/schedule/basket pages. Homepage: performance
      75&rarr;99, accessibility 97&rarr;100, LCP 12.2s&rarr;2.0s, page weight
      4.3MB&rarr;0.9MB. Internship report page: all four categories 100.
- [x] Fixed the ground-station photo rendering stretched in the Collaborations
      card &mdash; its parent `.console-body` is `display:grid` inside a
      flex-stretched card, so the image's row inherited the stretch; added
      explicit `width:100%; height:auto`.
- [x] **Contact + basket suggestion forms now actually submit** (8 Aug 2026) &mdash;
      both previously just showed an `alert()` and reset with nowhere for the
      data to go. Wired to FormSubmit.co's AJAX endpoint (`assets/js/forms.js`),
      staying on-page for the response instead of redirecting, plus a honeypot
      field against bot spam. Submissions email to humanoidr6@gmail.com.
- [x] **Live satellites over Chandigarh University** (18 Dec 2026). I replaced the old passes panel.
      The page now shows every listed satellite above the campus, updated each second. Each one has
      the frequency to tune to, with the Doppler shift included. I list only signals that a SatNOGS
      station heard in the last seven days. My orbit code matches python-sgp4 on 1,490 satellites
      to 2 mm. Against Skyfield the angles agree to 0.005° and the Doppler to 1 Hz at 437 MHz.

## Notes for editors

- **Encoding:** edit HTML strictly as UTF-8 (see `tasks/hand_off.md` — PowerShell
  `Set-Content` without `-Encoding UTF8` corrupted the file once).
- **Live sky and passes:** `assets/js/orbit.js` holds the orbit maths, and `assets/js/passes.js` draws
  the section. `WATCH` in `passes.js` lists the satellites in the next-passes table by catalogue
  number. Keep them in low orbit (period under 225 min). Raise `?v=` on `orbit.js`, `passes.js` and
  `style.css` after an edit.
- **Satellite data:** the `Overhead feed` workflow runs `tasks/overhead_feed.py` every three hours. It
  saves `overhead.json` on the `live-data` branch, and the page reads it from there. Keep that branch.
- **If the section says it could not load:** GitHub switches off scheduled workflows after 60 days
  without activity in the repo. Open Actions, choose `Overhead feed`, enable it and run it once.
- Local dev: any static server from the repo root (currently `http://localhost:8080/`).
