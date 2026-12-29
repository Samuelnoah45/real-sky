---
name: ui-ux-guidelines
description: Real Estate Sky design system and UI/UX conventions (adapted from the Market Muscles CRM guidelines). Use when building or restyling components and pages in frontend/ so they stay consistent with the design language.
user-invocable: true
disable-model-invocation: false
allowed-tools: Read
---

# Real Estate Sky Design System & UI/UX Guidelines

Real Estate Sky's frontend is Vue 3 + Vite + TypeScript with one plain stylesheet, `frontend/src/styles.css`. There is no Tailwind and no component library: the design language below is the Market Muscles CRM one, carried over as CSS custom properties and shared classes.

## Key design principles

1. **Clean and professional**: Stripe-inspired clarity.
2. **Consistency over creativity**: every page follows the same structure.
3. **Semantic tokens always**: never write a raw colour (`#fff`, `green`, `rgb(...)`) in a view or component. Use `hsl(var(--token))`.
4. **Green is primary**: `--primary: 136 45% 50%` (#47b965) is the single brand accent.
5. **Figtree is the voice**: one typeface for all UI text (self-hosted through `@fontsource-variable/figtree`).
6. **Dark mode parity**: every change must work in light and dark. Dark mode is the `.dark` class on `<html>`, toggled in the sidebar (`src/lib/theme.ts`).

## Tokens (defined in `styles.css`)

Tokens are HSL triplets: `hsl(var(--foreground))`, `hsl(var(--primary) / 0.14)`.

| Token | Usage |
|---|---|
| `--background`, `--card`, `--muted` | Page, surface and sunk surface |
| `--foreground`, `--muted-foreground` | Primary and secondary text |
| `--border`, `--input` | Dividers and control borders |
| `--primary` | Brand green for tints, rings and accents |
| `--primary-solid`, `--primary-solid-hover` | Fill of primary buttons (deep enough for white text) |
| `--primary-text` | Green used as text or icon colour (links, active nav) |
| `--destructive`, `--warning`, `--info`, `--violet` | Status hues for tints |
| `--*-text` variants | The same statuses as readable text in each mode |
| `--radius` (8px), `--radius-md` (6px), `--radius-sm` (4px) | Corner radii |
| `--shadow-sm`, `--shadow-md`, `--shadow-xl` | Elevation |

Green on white fails contrast as text and under white text, so use `--primary-text` for green text and `--primary-solid` for filled buttons. Keep `--primary` for tints, rings and borders.

## Building blocks

| Need | Use |
|---|---|
| Page title row | `<div class="page-header">` as the first child of the view root, with an `<h2>` and optional `<p class="muted">`; actions go on the right. It is sticky and frosted automatically. |
| Surface | `.card`; `.card.flush` when it holds only a table or an empty state |
| Table page | filters in `.chips` / `.toolbar` above a `.card.flush` with a `<table>`; numbers in `td.num` |
| Empty state | `<div class="empty">` with a lucide icon, a `<strong>` heading, a description and (when one exists) a primary action |
| Buttons | `.btn`, `.btn.btn-primary`, `.btn.btn-danger`, `.btn-link`, `.icon-btn` |
| Forms | `<form class="form">` with `<label>Text <input /></label>`; `.grid-2` and `.span-2` for two columns; `.actions` for the button row |
| Status | `.badge.badge-<status>` (user, property and sale statuses are mapped); `.tag` for neutral categories |
| Dialog | `AppModal` |
| Stat tile | `.stats` grid of `.card` with `.stat-top`, `.stat-value`, `.stat-note` |
| Icons | `lucide-vue-next` only, with `class="icon"` |

## Rules

- Use `lucide-vue-next` for all icons; never add another icon library.
- Status is never colour alone: badges always carry their text label.
- Text wears text tokens; a status hue belongs to the badge, not to table cells.
- Interactive targets are at least 40px tall on desktop and 44px on small screens.
- Every interactive element has a visible `:focus-visible` ring (global rule, do not remove it).
- Icon-only buttons need an `aria-label` and a `title`.
- Money is shown with `toLocaleString()` and the currency (ETB) in the column header or after the amount.
- Add a new status colour by extending the badge mapping in `styles.css`, not by inventing one-off classes in a view.
- Check both light and dark mode, and a narrow (phone-width) window, before calling a UI change done.

## Don'ts

- Raw colours or fonts in views and components.
- `<style>` blocks in a component for something a shared class already does.
- A second accent colour next to green.
- Custom badge colour variants per page.
