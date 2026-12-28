# repo/0005: Shared Docker images live in docker/

## Status

Accepted, 2026-12-28. Linear MAN-184.

## Context

The MiniLibX build and render image (`ghcr.io/mlrcbsousa/minilibx`) was built from the private pipeline repo, which is being archived. Two public projects (raycaster, fractals) pull it in CI. A new repo just for one Dockerfile would need someone to create it by hand.

## Decision

Shared images live in `docker/<name>/` in this repo. A workflow per image builds it and runs a smoke test on every PR that touches it, and pushes `ghcr.io/manuel-software/<name>` from `main`. The first is `docker/minilibx`.

## Consequences

- The image has a public, readable source next to the other shared pieces.
- The GHCR package must be made public once, by an org owner, after its first push.
- Projects switch from `ghcr.io/mlrcbsousa/minilibx` to `ghcr.io/manuel-software/minilibx`. The old image stays as it is until then.
