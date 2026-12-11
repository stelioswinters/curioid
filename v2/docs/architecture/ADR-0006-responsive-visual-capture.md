# ADR-0006: Four-viewport browser capture for visual preservation

- **Status:** Accepted for foundation acceptance
- **Date:** 11 December 2026
- **Scope:** Original homepage preservation and 2.0 preview acceptance

## Decision

Use Playwright with a pinned browser automation package to capture the real source homepage and the exact built CURIOID 2.0 preview at four fixed viewport sizes: desktop 1440×900, laptop 1280×800, tablet 820×1180 and phone 390×844. Keep the captures and machine-readable geometry/overflow metrics together as a GitHub Actions artifact.

The same run tests the 2.0 carousel's two groups of four, expected visible card count at each breakpoint, next/previous navigation, category filtering, Espen Pro catalogue search and horizontal page overflow. The capture does not claim a pixel-perfect score. A human must still review paired screenshots and record intentional differences.

## Source failure policy

The live source may be unavailable to a CI runner due to network, DNS, access or hosting behavior. In that case the script records the error, still captures and checks the 2.0 preview, uploads the artifact and leaves visual acceptance explicitly pending. It must never replace a failed source capture with a fabricated reference.

## Why

The homepage is a protected visual asset. Source DOM/CSS inspection is useful but cannot prove responsive visual parity. A consistent real-browser capture path makes the comparison reproducible and prevents a passing static build from being mistaken for visual acceptance.
