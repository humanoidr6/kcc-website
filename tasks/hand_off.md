# KCC Website Project: Hand-Off Document

**Date:** July 13, 2026
**Project:** Kalpana Chawla Centre (KCC) Website Refactor
**Local Dev Server:** `http://localhost:8000`

## 1. Current State & Architecture
- **Structure:** Single-page application built with HTML5, CSS3 (Vanilla), and minimal JS.
- **Theme:** Dark mode space-aesthetic with glassmorphism effects, a dynamic starfield background (`assets/js/starfield.js`), and smooth CSS animations.
- **Key Files:** 
  - `index.html` (Main markup)
  - `assets/css/style.css` (All styling and keyframes)
  - `assets/js/main.js` (Lightbox and UI events)
  - `tasks/` (Contains utility Python scripts used for regex cleanups and image processing).

## 2. Recent Major Changes (Session Summary)
- **CUSAT & KCCRSST Purged:** Removed all mentions of "CUSAT" and replaced all instances of "KCCRSST" with just "KCC".
- **Roadmap Added:** Extracted a 6-step mission roadmap from a user-provided poster and built a brand-new responsive CSS grid section (`#roadmap`) along with 6 core values.
- **Facilities & Ground Station Removed:** Completely stripped out the `#groundstation` section, Model Rocketry Lab, and `#facilities` sections.
- **Mission Log Updated:** Rewrote the `#missionlog` with 4 generic historical milestones since specific CUSAT items were removed.
- **Team Updated:** Added Prof. Eswar Sunkara as Senior Director with his image. Removed "Aerospace & Electronics" label from Faculty Mentors.
- **UI Tweaks:** Enlarged the `.datastrip` top bar text to `0.85rem` for better readability. Fixed the satellite image (converted from JPEG with a black background to a transparent PNG) and slowed its orbit from 52s to 75s.

## 3. Critical Quirks & Lessons Learned (WARNING)
- **The Mojibake Incident:** The `index.html` file suffered from severe double-encoding issues on Windows resulting in `â€”` characters scattering throughout the file. 
- **Cause:** Modifying `index.html` using Windows PowerShell `Set-Content` defaults to ANSI/Windows-1252, corrupting UTF-8 characters. 
- **Solution:** A Python script (`tasks/fix_and_log.py`) was written to strictly use `encoding="utf-8"` to purge and repair the characters. **Future developers MUST avoid using native PowerShell redirection or `Set-Content` without explicit `-Encoding UTF8` flags when modifying the HTML.**

## 4. Pending Tasks / Next Steps
- [x] **News/Updates Section:** Build a dynamic or static news ticker/grid.
- [x] **Contact Form:** Implement a functional contact section with form validation.
- [x] **SEO Optimization:** Generate `sitemap.xml`, `robots.txt`, and audit with Google Lighthouse.
- [x] **Print Stylesheet:** Add `@media print` rules for PDF generation.
- [ ] **Deployment:** Map to a custom domain when ready.

---

## Session Log — 16 Jul 2026 (Linux/Code)

- **Passes panel is now real**: `assets/js/passes.js` — vanilla SGP4 (WGS-72, near-Earth)
  computing live pass predictions over Gharuan; CelesTrak GP fetch → 12 h localStorage
  cache → bundled TLE fallback (works offline/file://). Verified against python-sgp4 and
  Skyfield before shipping. New `#passes` section after News; on-brand console styling
  replaced the orphaned `.passes-panel` placeholder CSS.
- **Print fixed**: `.rv` scroll-reveal elements printed as blank pages; print block now
  forces them visible.
- **Meta hygiene**: CUSAT removed from meta/og descriptions; `color-scheme` meta now
  `light` to match the CSS; og:image → optimized `assets/og.jpg` (1200×630).
- **Images**: ~25 MB → ~2.4 MB (certificate + inaugural PNGs converted to JPG, refs updated).
- **sitemap.xml**: now lists internship-report and internship-schedule pages.
- **Known gap**: `respond-basket.html` (BalloonSat news card) still missing → 404.

---

## Session Log — 18 Jul 2026 (Linux/Code)

Finished and shipped the basket-explorer work that was left uncommitted in the tree
on 17 Jul (card grid + exit animations), after verifying it end-to-end.

- **Project rows → card grid**: each project now shows code, title, a 2-line clamped
  skills line and a footer with the difficulty pill + team size (`.wp-project-card`,
  `.pc-*`). All 53 projects were checked to have `skills` and a `difficulty` that
  parses to one of Beginner/Medium/Advanced — all three have colour rules.
- **Exit animations**: `.is-closing` + a deferred hide keeps the panel/modal in the
  DOM for 200 ms so they can animate out. The pending timer doubles as the
  "is closing" flag, so a repeat close is a no-op and a re-open snaps the close to
  its end first. `prefers-reduced-motion` skips straight to the hide.
- **Fixed a mobile regression**: the card grid's `minmax(300px, 1fr)` had replaced the
  old `.wp-project-row` 640px single-column media query. On a 320px phone the panel's
  inner box is ~230px, so a 300px track overflowed horizontally. Now
  `minmax(min(300px, 100%), 1fr)`. Measured before/after in a 230px panel:
  scrollWidth 300 vs client 164 (overflow) → 164 vs 164 (clean).
- **Verified** with headless Chrome: an 18-assertion scripted run of the open/close
  paths (group → project → Escape → double-Escape → reopen-mid-close → back button)
  passed with no JS errors, plus desktop and narrow-panel render checks.

Testing note: Chrome clamps `--window-size` to a **500px minimum width**, so the
DESIGN.md mobile recipe does not actually produce a 390/320px viewport. To test narrow
layouts, constrain the container in injected CSS and compare `scrollWidth`/`clientWidth`
instead.

---

## Session Log — 18 Dec 2026

I rebuilt the `#passes` section. It now shows the satellites above Chandigarh University each second
and what they transmit.

- **What was wrong:** CelesTrak needed 23 to 34 seconds to answer, and the page gave up after 10. So the
  public page ran on its bundled orbits from 16 July. They were 155 days old and put the ISS about
  12,500 km out of place.
- **Data:** SatNOGS has the orbits and the signal reports, but a browser cannot read its API from another
  site. A scheduled workflow (`.github/workflows/overhead-feed.yml`) now collects both every three
  hours with `tasks/overhead_feed.py`. It saves one file, `overhead.json`, on the `live-data` branch.
  That branch always has a single commit, so the repo does not grow.
- **Page:** the orbit maths moved to `assets/js/orbit.js`. `assets/js/passes.js` draws the sky map, the
  live list, the details box and the next-passes table. It reads the file from
  `raw.githubusercontent.com`, then from the GitHub API, then from its saved copy. It refuses data
  older than 14 days, so an old orbit can never look live again.
- **What gets listed:** a satellite needs a good SatNOGS report from the last seven days on a transmitter
  marked active. NOAA 15, 18 and 19 are retired, so they stay out.
- **Falling satellites:** SatNOGS still lists 24153A as in orbit, but it came down on 16 December. The page
  now drops a satellite once drag has moved it more than 0.01 of an orbit since its orbit was measured
  (`MAX_DRAG`). I set that limit by comparing 247 older orbits with the current ones.
- **Limit to respect:** SatNOGS allows 60 report pages an hour without a login. The script reads 45 at
  most, and a normal run needs about 18.
- **Checks:** `orbit.js` matches python-sgp4 on 1,490 satellites to 2 mm. Every number on the page matches
  Skyfield at three times of day. I also ran six hours of sky in 10-second steps. I tested a hanging
  host, both hosts down, broken data, old data and the hourly reload, and widths from 320 to 1440 px.
