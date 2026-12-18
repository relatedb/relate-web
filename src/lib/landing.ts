// The data a project landing page is made of (ADR-0080): the hero, then sections of cards. The
// template in src/components/landing/ draws only this, so an event, a category (ADR-0086) or any other
// collection fills the same model and gets the same page. Nothing here knows about projects or awards.

/** A card's colour, from the site's tokens (never a hex): the template maps each to a tint in landing.css. */
export type LandingTone = 'brand' | 'rel' | 'warm' | 'success' | 'muted';

export interface LandingCard {
  id: string;
  title: string;
  /** Where the card goes: our page for the project (ADR-0085). */
  url: string;
  /** The repository itself: the foot's button, so GitHub is one click from every card. */
  github: string;
  /** The line under the title. */
  blurb?: string;
  /** The small label above the title ("1st place", "Most starred"). */
  eyebrow?: string;
  tone: LandingTone;
  /** The line under the title: the repository's full name, when the title is the project's own name. */
  subtitle?: string;
  /** Plain labels under the blurb (the project's category). */
  chips: { label: string; emoji?: string; /** The category's page, when it has one. */ href?: string }[];
  badge?: { src: string; alt: string };
}

/**
 * How a section lays its cards out. `podium`: the ranked places, the first raised in the middle (a
 * column on a phone). `rail`: a row that scrolls sideways, for a handful of cards. `grid`: compact
 * cards in a grid, for many.
 */
export type LandingLayout = 'podium' | 'rail' | 'grid';

export interface LandingGroup { label?: string; emoji?: string; cards: LandingCard[] }
export interface LandingSection { id: string; title: string; emoji?: string; blurb?: string; layout: LandingLayout; groups: LandingGroup[] }

export interface LandingHero {
  kicker: string;
  /** Drawn before the kicker, decorative (an emoji from the site's emoji font). */
  emoji?: string;
  title: string;
  lede: string;
  art?: { src: string; alt: string; width: number; height: number };
  stats: { value: string; label: string }[];
  actions: { label: string; href: string; external?: boolean }[];
  /** The awards the page's subject holds, as badges (each leads to its event's page when it has one). */
  /** The stage's colour: the campaign green by default. */
  hue?: 'blue';
  badges?: { src: string; alt: string; href?: string; /** The same badge in its short form, drawn on a narrow screen. */ compact?: string; /** What it says ("1st place"), shown beside the short form. */ label?: string }[];
  /** Plain labels under the lede (the project's category). */
  chips?: { label: string; emoji?: string; href?: string }[];
  /** The repository, as the GitHub mark in the stage's top-right corner. */
  github?: { href: string; label: string };
}
