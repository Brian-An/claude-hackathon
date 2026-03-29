# ClaimPilot — Design System & Brand Guidelines

---

## Design Philosophy

Wealthsimple earns trust by looking like it doesn't need to try. No flashy gradients, no startup energy, no "fun" illustrations. Just confident typography, extreme whitespace, and a near-editorial quality that says: **"We're serious about your money."**

ClaimPilot follows the same principle. We're handling people's government benefits — real money, real paperwork, real stakes. The design should feel like a premium financial product that happens to be free. Every pixel should communicate: **"Your money is safe with us. We know what we're doing."**

---

## Brand Personality

- **Authoritative**, not corporate
- **Refined**, not decorative
- **Precise**, not minimal
- **Canadian fintech**, not Silicon Valley startup

Wealthsimple's key move: they make finance feel *editorial* — like a well-designed magazine about money, not a bank. We do the same with government benefits.

---

## Color Palette

Wealthsimple uses an almost monochromatic palette with one or two accent colors. The power comes from restraint — when everything is black and white, the one green number on screen commands total attention.

### Core

| Name | Hex | Usage |
|------|-----|-------|
| **Black** | `#0A0A0A` | Primary text, headings, high-emphasis elements |
| **Charcoal** | `#3D3D3D` | Secondary text, body copy |
| **Stone** | `#6E6E6E` | Tertiary text, labels, captions |
| **Mist** | `#E8E8E8` | Borders, dividers, subtle separators |
| **Fog** | `#F5F5F3` | Page background — warm off-white, not sterile |
| **White** | `#FFFFFF` | Card surfaces, input backgrounds |

### Accent

| Name | Hex | Usage |
|------|-----|-------|
| **Vault Green** | `#0B8A4B` | Dollar amounts only — this color means money |
| **Vault Light** | `#E6F4ED` | Green tinted backgrounds for confirmed benefits |

### Functional

| Name | Hex | Usage |
|------|-----|-------|
| **Active** | `#0A0A0A` | Black — buttons, active states, focused inputs |
| **Waiting** | `#B8860B` | Dark gold — needs user input, pending |
| **Waiting Light** | `#FDF6E3` | Gold tint background |
| **Disabled** | `#C4C4C4` | Inactive, not eligible — neutral, never negative |

### Rules

- **Green is sacred.** Vault Green only appears next to dollar amounts or confirmed eligibility. If it's not about money, it's not green.
- **No blue.** Blue is for banks. We're not a bank. We're the antidote to banks and government websites.
- **No red.** Ever. "Not eligible" is Disabled gray. Red implies fault — our users are not at fault.
- **Near-black over pure black on Fog backgrounds.** `#0A0A0A` on `#F5F5F3` is softer on the eyes than `#000000` on `#FFFFFF`, matching Wealthsimple's warm, editorial feel.

---

## Typography

### Font

**Inter** — Wealthsimple uses a custom sans-serif, but Inter is the closest free equivalent with excellent legibility and a professional, neutral tone.

Fallback: `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`

### Scale

Wealthsimple uses oversized headings with generous line height. Text breathes.

| Element | Size | Weight | Line Height | Letter Spacing | Color |
|---------|------|--------|-------------|----------------|-------|
| Dollar counter | 64px / 4rem | 600 | 1.0 | `-0.03em` | Vault Green |
| Page heading | 36px / 2.25rem | 600 | 1.15 | `-0.02em` | Black |
| Section heading | 22px / 1.375rem | 600 | 1.3 | `-0.01em` | Black |
| Body | 16px / 1rem | 400 | 1.6 | `0` | Charcoal |
| Label / caption | 13px / 0.8125rem | 500 | 1.4 | `0.02em` | Stone |
| Overline / tag | 11px / 0.6875rem | 600 | 1.3 | `0.08em` | Stone, uppercase |

### Rules

- **Negative letter-spacing on headings.** This is what makes large type feel expensive. `-0.02em` on page headings, `-0.03em` on the dollar counter.
- **Positive letter-spacing on overlines.** Small uppercase labels get `0.08em` tracking for legibility and a premium feel.
- **Generous line height on body.** 1.6 makes paragraphs feel spacious and readable, like a magazine article.
- **Two weights only.** Regular (400) for body text. Semibold (600) for everything else. No bold. No light. Restraint is the point.

---

## Spacing & Layout

### Grid

- Max content width: **880px** — narrower than typical, forces focus
- Side padding: **20px** mobile, **40px** tablet, **80px** desktop
- All content centered on page

### Spacing Scale

Base unit: **8px**. Use: 4, 8, 12, 16, 24, 32, 48, 64, 96.

| Context | Spacing |
|---------|---------|
| Between major sections | 96px |
| Between cards in a grid | 16px |
| Inside a card, between elements | 16px |
| Between a heading and its content | 24px |
| Between text blocks | 12px |
| Between label and input | 8px |

### Rule: Sections are separated by space, not lines.

Wealthsimple rarely uses visible dividers. Sections are separated by generous vertical whitespace (64–96px). If you feel the need for a line, add more space instead.

---

## Components

### Benefit Card

```
┌─────────────────────────────────────┐
│  FEDERAL TAX CREDIT                 │  ← Overline: 11px, Stone, uppercase, tracked
│                                     │
│  GST/HST Credit                     │  ← Name: 18px, Semibold, Black
│                                     │
│  $456/yr                            │  ← Value: 28px, Semibold, Vault Green
│                                     │
│  Your household income qualifies    │  ← Reason: 14px, Regular, Charcoal
│  you automatically.                 │
│                                     │
│  Apply →                            │  ← Text link: 14px, Semibold, Black, underline on hover
└─────────────────────────────────────┘
```

- Background: White
- Border: 1px `#E8E8E8`
- Border-radius: **8px** — Wealthsimple uses modest rounding, not bubbly
- Shadow: none — borders only, shadows are for popups
- Hover: border shifts to `#C4C4C4`
- Entry animation: fade in + translate-y 8px → 0, 400ms, ease-out

### Agent Status Card (during hunt)

```
┌─────────────────────────────────────┐
│  HOUSING ASSISTANCE                 │  ← Overline
│  Searching municipal databases...   │  ← Status: 14px, Stone
│  ◉                                  │  ← Small dot, top-right corner
└─────────────────────────────────────┘
```

Minimal. No progress bars. Just the category name, a one-line status, and a status dot.

**States:**

| State | Dot | Status Text |
|-------|-----|-------------|
| Searching | Black, pulsing (opacity) | "Searching [source]..." |
| Found | Vault Green, solid | "$1,456 across 2 programs" |
| Needs input | Dark Gold, solid | "One detail needed" |
| Complete | Vault Green, solid | "3 programs found" |
| No results | Stone, solid | "No programs found" |

No background color changes on cards. The dot and text communicate state. Calm, not noisy.

### Dollar Counter

The dominant visual on the hunt page. Nothing else competes with it.

```
                $7,240
        estimated annual benefits
```

- `$` prefix: same size, same weight, same color — it's part of the number, not a label
- `font-variant-numeric: tabular-nums` — non-negotiable, digits must not shift
- Count-up: 1.2s duration, `cubic-bezier(0.16, 1, 0.3, 1)` — fast start, long settle
- Below: "estimated annual benefits" in 13px Stone, uppercase, tracked
- No glow, no shadow, no decoration. The number speaks for itself.

### Inline Question

```
┌─────────────────────────────────────────────────┐
│  I found you may qualify for the Ontario         │
│  Trillium Benefit — $1,040/yr — but I need       │
│  one detail to confirm.                          │
│                                                  │
│  Do you pay rent? If so, roughly how much        │
│  per month?                                      │
│                                                  │
│  ┌──────────────────────────┐                    │
│  │  $ _____________/month   │     [Confirm →]    │
│  └──────────────────────────┘                    │
└─────────────────────────────────────────────────┘
```

- Background: Fog (`#F5F5F3`)
- Border: 1px `#E8E8E8`
- Border-radius: 8px
- No accent-colored left border — too decorative. The card itself is the container.
- Input field: White background, 1px `#E8E8E8` border, 8px radius
- Button: Black background, white text, 8px radius, no border — Wealthsimple-style primary button

### Buttons

| Type | Style |
|------|-------|
| Primary | Black background, white text, 8px radius, 48px height, 16px Semibold |
| Secondary | White background, 1px Black border, black text, 8px radius |
| Text | Black text, semibold, underline on hover, no background |
| Destructive | N/A — we don't have destructive actions |

Hover on primary: `#3D3D3D`. Transition: 150ms ease.

No rounded-full pill buttons. No colored buttons. Black and white only.

### Inputs

- Height: 48px
- Background: White
- Border: 1px `#E8E8E8`, transitions to `#0A0A0A` on focus
- Border-radius: 8px
- Padding: 0 16px
- Font: 16px Regular, Black
- Placeholder: Stone
- No labels floating inside the input. Labels sit above, 13px, Semibold, Stone.

### Intake Cards

Wealthsimple's onboarding is one question at a time, full-screen, centered, oversized type.

```
                ○ ○ ● ○ ○

    Where are you located?


      ┌───────────────────────────┐
      │  Postal code              │
      └───────────────────────────┘


               [Continue →]
```

- Question text: 28px, Semibold, Black, centered
- Input or option cards centered below with 32px gap
- Selectable options (e.g., employment status): 48px tall cards, 1px border, 8px radius. Selected state: Black background, white text.
- Progress: 5 dots, 6px diameter, `#C4C4C4` default, `#0A0A0A` current
- Transition between questions: crossfade, 300ms

### Browser View (Application Phase)

```
┌──────────────────────────────────────────────────┐
│                                                  │
│  APPLYING FOR                                    │  ← Overline
│  Ontario Trillium Benefit · $1,040/yr            │  ← Heading + green value
│                                                  │
├────────────────────────────┬─────────────────────┤
│                            │                     │
│                            │  ✓ Page loaded      │
│   [Screenshot]             │  ✓ Full name        │
│                            │  ✓ Date of birth    │
│                            │  ◉ Address          │  ← current field
│                            │                     │
│                            │                     │
│                            ├─────────────────────┤
│                            │                     │
│                            │  This form asks     │
│                            │  for your SIN.      │
│                            │  Enter it below.    │
│                            │                     │
│                            │  [___________]      │
│                            │                     │
├────────────────────────────┴─────────────────────┤
│                                                  │
│   [⏸ Pause]    [Flag an error]    [Approve →]    │
│                                                  │
└──────────────────────────────────────────────────┘
```

- Screenshot container: 1px `#E8E8E8` border, 8px radius, no shadow
- Activity items: checkmarks in Stone, current item in Black with pulsing dot
- Control bar: bottom, separated by Mist border-top
- "Approve →" only appears on the final review page, styled as primary button

---

## Motion & Animation

### Principles

Wealthsimple animations are **slow and confident**. Nothing snaps. Everything eases.

1. **Slow by fintech standards.** 300-500ms. This communicates "we're not in a rush — your money is safe."
2. **Ease-out curves.** Elements arrive confidently — decelerate into their position.
3. **No bounce, no spring, no overshoot.** Those are playful. We are not playful.
4. **Opacity first, transform second.** Most transitions are simple fades. Movement is subtle (8-12px translate, never more).

### Specific Animations

| Element | Animation | Duration | Easing |
|---------|-----------|----------|--------|
| Benefit card appearing | Fade in + translate-y 8px→0 | 400ms | ease-out |
| Dollar counter update | Number count-up | 1200ms | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Intake question transition | Crossfade | 300ms | ease |
| Agent status text change | Crossfade | 200ms | ease |
| Screenshot update in browser view | Crossfade | 200ms | ease |
| Inline question appearing | Fade in + translate-y 8px→0 | 350ms | ease-out |
| Page/route transition | Fade | 250ms | ease |
| Card hover (border color) | Color transition | 150ms | ease |

### Pulsing Dot

```css
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
/* duration: 2s — slow, calm, not frantic */
```

---

## Iconography

Use **Lucide Icons**, stroke only, 1.5px stroke width.

| Concept | Icon | Size |
|---------|------|------|
| Searching | `loader-2` (slow spin, 3s per rotation) | 16px |
| Confirmed | `check` (no circle) | 16px |
| Needs input | `circle-dot` | 16px |
| Money | None — the dollar sign in the number is enough | — |
| Document | `file-text` | 16px |
| Sensitive | `lock` | 16px |
| Pause | `pause` | 20px |
| Flag | `flag` | 20px |
| Approve | `check` | 20px |
| Chain discovery | `arrow-right` | 14px |
| External link | `arrow-up-right` | 14px |

### Rule: Icons are secondary to text.

Icons never appear without a text label. They support — they don't replace. Color: always Stone or Black, never colored.

---

## Photography & Illustration

**None.** No stock photos. No illustrations. No 3D renders. No mascots. No emoji.

The data is the visual. The numbers are the hero. If a screen feels empty, you haven't made the typography confident enough.

The one exception: the live Playwright screenshots during the application phase. Those are functional, not decorative.

---

## Dark Mode (stretch goal)

| Light | Dark |
|-------|------|
| Fog `#F5F5F3` | `#111111` |
| White `#FFFFFF` | `#1A1A1A` |
| Black `#0A0A0A` | `#EDEDED` |
| Charcoal `#3D3D3D` | `#B0B0B0` |
| Stone `#6E6E6E` | `#888888` |
| Mist `#E8E8E8` | `#2A2A2A` |

Vault Green stays `#0B8A4B`. It pops harder on dark. That's the point.

Buttons invert: primary becomes white background with black text.

---

## Summary: The 5 Commandments

1. **Green means money.** Nowhere else.
2. **Space, not lines.** Separate with whitespace, not dividers.
3. **Two weights.** Regular and Semibold. That's it.
4. **Slow and confident.** Animations are 300ms+. Nothing snaps.
5. **The number is the hero.** If you're designing a screen, ask: "Where's the number?" If there isn't one, you're on the wrong screen.