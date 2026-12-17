# ADR-0083: Cookiebot is the consent banner

Status: Proposed

Date: 2026-12-10

## Context

ADR-0063 put Google Tag Manager behind a small banner written in this repository, with the
choice kept in local storage. The site belongs to an organisation that runs one consent
platform, Cookiebot, across its other public sites. That platform keeps the consent record,
the cookie declaration and the per-region rules in one place, and the people answerable for
consent audit it there. A hand-written banner on one site sits outside that record: its
choices are not logged, its cookies are not scanned or declared, and its rules can drift
from the rest. ADR-0063 expected this, and noted that a platform could replace the banner.

## Decision

Cookiebot replaces the site's own banner. Its script loads with the page on every indexable
build, shows the banner, stores the choice in its own cookie, and sets the standard consent
signals. The site joins the organisation's existing Cookiebot domain group, so the banner's
text, its regions and its cookie declaration are the ones managed there. The site's stylesheet
draws the banner with the design tokens, with both buttons at equal weight as before.

The rule from ADR-0063 that matters stays: the tag container is requested only after
consent. The loader waits for Cookiebot to report the visitor's consent and loads the
container when it covers statistics or marketing. Withdrawing consent after the container
has loaded reloads the page. The footer's "Cookie settings" button reopens Cookiebot's
banner. A preview build loads neither script, and the playground is unchanged.

## Alternatives considered

- **Keeping the site's own banner.** Rejected: its choices and cookies stay outside the
  consent record the organisation maintains and audits.
- **Loading Cookiebot from the tag container, as the organisation's main site does.**
  Rejected: the container would have to load for every visitor before any choice, which
  ADR-0063 ruled out because the request itself carries the visitor's address.
- **A separate Cookiebot domain group for this site.** Rejected: a second configuration to
  keep in step, and a visitor's choice would not carry across the organisation's sites.
- **Cookiebot's automatic blocking mode.** Rejected: it must load synchronously and rewrite
  the page's scripts, and the only script that needs consent is already gated by the loader.

## Consequences

- Every indexable page now requests Cookiebot's scripts, from `consent.cookiebot.com` and
  `consentcdn.cookiebot.com`, before any choice; the privacy page says so.
- Every visitor is asked first, in every region, as with ADR-0063's banner. That follows the
  domain group's settings, not this repository: if the group ever implied consent for a
  region, the container would load there without a click.
- The banner's wording and markup come from the domain group's template. The site's styles
  sit on top of it, so a change to that template can break the banner's look here.
- The domain must be listed in the domain group before release, or no banner shows and the
  container never loads.
- Choices made in the old banner are not carried over; visitors are asked again.
- The Cookiebot group ID is in the loader beside the container ID.
