# capture/0001: One framework-free camera for every app

## Status

Proposed, 2026-12-23.

## Context

secure-photobooth has a camera in plain JavaScript inside its editor page. The recipe app needs photos and short video clips, and it is Vue. Browsers only give a page the camera over https, and home-server apps are often opened over http.

## Decision

`@manuel-software/capture` holds the camera: opening, flipping, freezing a frame, recording a short clip and switching the light off. It ships plain ES modules with no dependencies, plus `capture()`, a ready-made full-screen dialog. Sound is off by default. On http, or when the camera is refused, it falls back to the phone's own camera app through a file input.

## Consequences

- Vue, React and plain pages use the same camera.
- This is the first package with runtime code and a screen, not only tokens.
- The dialog brings its own small stylesheet and does not depend on `@manuel-software/tokens`.
- secure-photobooth keeps its own copy, because it has a rule of no frameworks or libraries.
