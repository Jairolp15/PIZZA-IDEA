---
name: Artisanal Architectural
colors:
  surface: '#111416'
  surface-dim: '#111416'
  surface-bright: '#36393d'
  surface-container-lowest: '#0b0f11'
  surface-container-low: '#191c1f'
  surface-container: '#1d2023'
  surface-container-high: '#272a2d'
  surface-container-highest: '#323538'
  on-surface: '#e1e2e6'
  on-surface-variant: '#d8c3b4'
  inverse-surface: '#e1e2e6'
  inverse-on-surface: '#2e3134'
  outline: '#a08d80'
  outline-variant: '#524439'
  surface-tint: '#ffb77b'
  primary: '#ffb77b'
  on-primary: '#4d2700'
  primary-container: '#c8803f'
  on-primary-container: '#432100'
  inverse-primary: '#8c4f10'
  secondary: '#c6c6c9'
  on-secondary: '#2f3133'
  secondary-container: '#454749'
  on-secondary-container: '#b4b5b7'
  tertiary: '#c9c6c0'
  on-tertiary: '#31312c'
  tertiary-container: '#92918b'
  on-tertiary-container: '#2a2a26'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#ffdcc2'
  primary-fixed-dim: '#ffb77b'
  on-primary-fixed: '#2e1500'
  on-primary-fixed-variant: '#6d3a00'
  secondary-fixed: '#e2e2e5'
  secondary-fixed-dim: '#c6c6c9'
  on-secondary-fixed: '#1a1c1e'
  on-secondary-fixed-variant: '#454749'
  tertiary-fixed: '#e5e2db'
  tertiary-fixed-dim: '#c9c6c0'
  on-tertiary-fixed: '#1c1c18'
  on-tertiary-fixed-variant: '#474742'
  background: '#111416'
  on-background: '#e1e2e6'
  surface-variant: '#323538'
typography:
  display-lg:
    fontFamily: ebGaramond
    fontSize: 64px
    fontWeight: '400'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: ebGaramond
    fontSize: 40px
    fontWeight: '400'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: ebGaramond
    fontSize: 48px
    fontWeight: '400'
    lineHeight: '1.2'
  headline-md:
    fontFamily: ebGaramond
    fontSize: 32px
    fontWeight: '400'
    lineHeight: '1.3'
  headline-sm:
    fontFamily: ebGaramond
    fontSize: 24px
    fontWeight: '500'
    lineHeight: '1.4'
  body-lg:
    fontFamily: hankenGrotesk
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: hankenGrotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  label-md:
    fontFamily: hankenGrotesk
    fontSize: 14px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: 0.05em
  label-sm:
    fontFamily: hankenGrotesk
    fontSize: 12px
    fontWeight: '500'
    lineHeight: '1.2'
    letterSpacing: 0.02em
spacing:
  unit: 4px
  gutter: 24px
  margin-desktop: 64px
  margin-mobile: 20px
  container-max: 1280px
---

## Brand & Style
The design system embodies a premium, architectural aesthetic tailored for a high-end culinary experience. It fuses historical reverence with contemporary precision, moving away from typical rustic pizzeria tropes toward a "Brutalist-Luxury" intersection. 

The personality is authoritative, sophisticated, and intentional. By employing zero-radius corners and a high-contrast dark mode, the interface mimics the structural integrity of a modern kitchen—sharp, clean, and uncompromising. Visual interest is generated through meticulous typography and copper-toned accents rather than decorative flourishes, ensuring the photography of the artisanal product remains the focal point.

## Colors
The palette is rooted in a "Copper & Slate" narrative, designed for a high-end dark mode experience.

- **Primary (Copper):** Used exclusively for high-priority actions, active states, and critical brand moments. It represents the warmth of the wood-fired oven.
- **Secondary (Deep Slate):** The foundational canvas. This shade provides the structural depth necessary for a premium feel, avoiding pure black to maintain a softer, more "inked" texture.
- **Tertiary (Cream):** The primary typographic color. It offers a softer, more legible contrast against the slate than pure white, evoking the organic nature of flour and dough.
- **Neutral (Charcoal):** Used for surface elevation, borders, and secondary UI elements to create subtle hierarchy within the dark environment.

## Typography
The typographic strategy balances the grace of a classical serif with the industrial clarity of a modern sans-serif.

**EB Garamond** is reserved for headlines and editorial moments. It should be typeset with tight tracking in larger sizes to emphasize its elegant, calligraphic roots. 

**Hanken Grotesk** handles all functional UI, body copy, and data-driven content. Its sharp, contemporary apertures ensure high legibility in dark mode. Use uppercase styling for labels to create a sense of "architectural signage" throughout the interface.

## Layout & Spacing
The design system utilizes a rigid 12-column grid for desktop and a 4-column grid for mobile. The layout philosophy is "expansive and centered," utilizing generous outer margins to drive focus toward the content.

Spacing follows a strict 4px base unit. Component internal padding should be generous to reinforce the premium feel. Sections should be separated by significant vertical whitespace (80px to 120px) to allow the "Copper & Slate" aesthetic to breathe.

## Elevation & Depth
Depth is achieved through **Tonal Layering** rather than traditional shadows. In this system, "higher" elements are represented by slightly lighter fills rather than blurs.

- **Level 0 (Base):** Deep Slate (#1a1c1e).
- **Level 1 (Cards/Inputs):** Charcoal (#2a2d30).
- **Level 2 (Popovers/Modals):** Lighter Slate variation (#35393d).

Borders are the primary method of separation. Use 1px solid lines in high-contrast (Cream at 10% opacity) to define boundaries without adding visual clutter. Avoid drop shadows entirely to maintain the flat, architectural look.

## Shapes
The shape language is strictly **Sharp (0px radius)**. Every button, input field, card, and image container must have 90-degree corners. This evokes a sense of custom-built precision and professional kitchen equipment (stainless steel tables, stone ovens). This absence of rounding distinguishes the product from mass-market, "friendly" consumer apps and positions it as a high-end culinary service.

## Components

### Buttons
Primary buttons utilize a solid Copper (#b87333) fill with dark Slate text. Secondary buttons use a Cream outline with Cream text. All buttons are strictly rectangular with significant horizontal padding. Hover states for primary buttons should involve a slight darkening of the copper or a shift to an architectural "brushed" texture effect.

### Input Fields
Inputs consist of a Charcoal background and a 1px bottom-border in Cream. Upon focus, the bottom border transitions to Copper. Place labels above the field in uppercase Hanken Grotesk.

### Cards
Cards are defined by their background color (Level 1 elevation) and sharp corners. They do not use shadows. Information hierarchy within cards is driven by typography size and the contrast between the Cream body text and Copper accents.

### Selection Controls
Checkboxes and radio buttons are custom-styled as sharp squares. When selected, they fill with Copper. 

### Menu Items (Special Component)
For a high-end pizzeria, menu items require a distinct layout: Serif name on the left, price on the right, with a dotted "leader" line connecting them, emphasizing the sophisticated, traditional menu aesthetic.