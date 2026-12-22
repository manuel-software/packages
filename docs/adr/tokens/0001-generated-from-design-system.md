# tokens/0001: Tokens generated from the design system, tokens only

## Status

Accepted, 2026-12-20. Linear MAN-130, MAN-132, MAN-134, MAN-136.

## Context

The manuel.software design system artifact is the source of the look; repos were copying values by hand. The logo rendered wrong when it was retyped as text.

## Decision

`@manuel-software/tokens` is generated from the design system's `tokens.json` (kept verbatim in `src/design-system.json`), never hand-copied. It ships light and dark colours with the shadcn variable names, type (Host Grotesk, JetBrains Mono), spacing and radius as CSS variables, TypeScript constants, a Tailwind v4 theme and a Tailwind v3 preset, plus the real logo SVGs. No components.

## Consequences

- One source of truth; a design change is a new `src/design-system.json` and a release.
- The logo is always the SVG, never text.
