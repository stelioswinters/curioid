# ADR-0006: Four-viewport browser capture for visual preservation

- **Status:** Accepted for foundation acceptance
- **Date:** 11 December 2026
- **Scope:** Original homepage preservation and 2.0 preview acceptance

## Decision

Use Playwright with a pinned browser automation package to capture the exact protected `main` source snapshot and the exact built CURIOID 2.0 preview at four fixed viewport sizes: desktop 1440×900, laptop 1280×800, tablet 820×1180 and phone 390×844. Keep the captures and machine-readable geometry/overflow metrics together as a GitHub Actions artifact.

The same run tests the 2.0 carousel's two groups of four, expected visible card count at each breakpoint, next/previous navigation, category filtering, Espen Pro catalogue search and horizontal page overflow. The capture does not claim a pixel-perfect score. A human must still review paired screenshots and record intentional differences.

## Source reference and live-site probe

The baseline is checked out from protected `main` at exact commit `4fb229efa31144272f51c03135b5de3475507421`, whose root HTML identifies release `v0.1.625`. CI serves that source snapshot locally at `/curioid/`, so all relative assets resolve under the same path as the 2.0 preview. This is a reproducible snapshot of the current GitHub Pages source, not a claim that the custom domain response itself was captured.

The workflow probes `https://stelioswinters.com/curioid/` separately and records its status. A direct browser capture attempt returned HTTP 403 to the CI runner. The local main snapshot avoids fabricating a baseline and allows a genuine side-by-side source/preview screenshot pair. If the checked-out source snapshot itself cannot be captured, the run fails and the error is preserved in the artifact.

## Why

The homepage is a protected visual asset. Source DOM/CSS inspection is useful but cannot prove responsive visual parity. A consistent real-browser capture path makes the comparison reproducible and prevents a passing static build from being mistaken for visual acceptance.
