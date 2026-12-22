# tokens/0002: A separate type scale and tokens for slides

## Status

Accepted, 2026-12-20. Linear MAN-133.

## Context

The web sizes (15px body, 11px mono) are too small on a 1920×1080 slide; the "AI at work, a 101" deck showed it.

## Decision

Add a slide set: display 120, h2 72, h3 40, body 28, mono and meta 24 (nothing under 24); 128px margins, footer at y 892; a dark statement slide (`#0a0a0b`, `#f2f2f0`, `#7b93ff`, `#222226`, the dark theme's values); a small chart palette per theme (accent, ink, grey, a quiet "rest" tone); the Burning Ship fractal on the cover's right 38%. They live in `src/slides.json` until the design system has a slides section.

## Consequences

Decks, docs and posters share one look without re-deciding sizes.
