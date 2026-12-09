# Design System: TruckConnect Driver

This file is the visual source of truth. With a mockup, the ui-reviewer
compares against the mockup; **without a mockup, it reviews against this
file**. Keep every rule concrete and verifiable. No "should look nice".

**Mockups live in `docs/mockups/`**: the original HTML plus a PNG of the
phone frame (393×852) for each screen, which is what the ui-reviewer's Mode A
compares against. The table that maps screens to mockups is in
`docs/CLAUDE_MOBILE.md` → "Pantallas y su mockup". Mockups 10, 12, 13 and 14
are the redesign and have notes files. Notifications and the three
Incidents screens have **no mockup**: they are reviewed against this file.

The tokens come from the visual redesign of 2026-12-09 (the mockups 10, 12, 13
and 14 in `docs/mockups/`). In code they live in `src/theme/tokens.ts`. Use
the roles, never a raw hex and never `palette` (an ESLint rule fails outside
`src/theme/`).

**Content versus style.** Each redesigned mockup has a `<name>.notes.md` next
to it. The notes rule on **content** (what the screen shows, says and does,
and what the drawing invented and the app does not build). The mockup rules on
**style** (color, radius, cards, chips, hierarchy). Where they disagree, the
notes win.

**The user is driving.** That decides most of the rules below: big targets,
big type, high contrast in direct sunlight, as few taps as possible, nothing
that demands sustained attention (`docs/CLAUDE_MOBILE.md`, rule 2).

## Tokens

### Color

| Role (`colors.*`) | Value               | Usage                                               |
| ----------------- | ------------------- | --------------------------------------------------- |
| `primary`         | `#0F5C42`           | Primary actions, links, active tab icon and text    |
| `primaryPressed`  | `#0B4A35`           | Pressed state of primary                            |
| `primaryTint`     | `#E1F0E9`           | Active tab background, "Valid" chip, light-on-green |
| `surface`         | `#FFFFFF`           | Cards, sheets                                       |
| `surfaceMuted`    | `#EEF2F0`           | Cells inside a card, pressed rows, skeletons        |
| `background`      | `#F3F6F4`           | Screen background                                   |
| `text`            | `#0E1A14`           | Body text, titles                                   |
| `textMuted`       | `#55655C`           | Captions, metadata (5.67:1 on the background)       |
| `onPrimary`       | `#FFFFFF`           | Text on primary (7.99:1)                            |
| `border`          | `#E1E8E4`           | Dividers, card and input borders                    |
| `brandGradient`   | `#0B4A35 → #0F5C42` | Sign in background only                             |

**Semantic states.** They follow the traffic light in `docs/CLAUDE_MOBILE.md`
→ "Colores semánticos", the same one the admin panel uses. Each state has a
background, an accent (border, dot, icon) and a text color readable on that
background:

| State              | Background | Accent    | Text      | Means                                                 |
| ------------------ | ---------- | --------- | --------- | ----------------------------------------------------- |
| Success (green)    | `#E1F0E9`  | `#1F9D6B` | `#0B4A35` | DELIVERED, APPROVED, fatigue < 9h, "Valid"            |
| Warning (amber)    | `#FFF1D6`  | `#E8820C` | `#6B4200` | Doc expiring, fatigue 9–11h, PENDING                  |
| Danger (red)       | `#FDE8E6`  | `#D92D20` | `#B42318` | EXPIRED, SUSPENDED, fatigue > 11h, CANCELLED          |
| In progress (blue) | `#E9F0FF`  | `#1E3FA8` | `#1E3FA8` | EN_ROUTE, AT_PICKUP, LOADING, IN_TRANSIT, AT_DELIVERY |

Warning also has `backgroundSoft` `#FFF6E3` (the large expiring-document card)
and `action` `#8A5300` (the amber button, white text 6.33:1). The success and
warning **accents never carry text** (3.45:1 and 2.75:1): they only fill
charts and dots next to a label or icon. `scheduled` (violet) marks a
scheduled order and `decorative` holds the avatar and the route line.

Rules: success/warning/danger/in-progress appear only with their meaning.
Contrast ≥ 4.5:1 for all text (3:1 for text ≥ 24px); `src/theme/tokens.test.ts`
checks every pair. Never convey a state by color alone: pair it with a label
or icon.

### Spacing

Scale: **4 / 8 / 12 / 16 / 24 / 32 px** (`spacing.xs … xxl` in tokens). Every
margin, padding and gap comes from the scale. Screen horizontal padding is
20–24px in the mockups (`px-5`/`px-6`); use 24 (`xl`) unless matching a
mockup exactly. Same relationship = same spacing.

### Typography

- Font: **Inter** (400, 500, 600, 700, 800), bundled with the app through
  `@expo-google-fonts/inter`. Never loaded from a CDN: a loading dock has no
  signal. In React Native the weight is the family (`Inter_600SemiBold`),
  not `fontWeight`; use `fontFamily.*` from tokens.
- **Minimum 16px for anything the driver must read.** The mockups use 12–14px
  for secondary metadata (`text-xs`/`text-sm`): that is acceptable only for
  non-essential captions, never for an instruction, a status or an action.
- Scale: 12 (caption, non-essential legends only) / 16 (body) / 18 (lead, buttons) / 24 (screen title) / 30 (display).
- Hierarchy by size + weight, never by color alone.

### Shape & elevation

- Radius: `chip` **14** (chips and cells), `card` **24** (cards), `hero` **28**
  (the main card of each screen), `full` (buttons, the bottom bar, avatars).
  `md`, `lg` and `xl` (8, 12, 16) stay for forms and dialogs.
- Shadow: `shadow.card` (`rgba(14,26,20,0.12)`, offset 0/8, blur 24) on the
  bottom bar and the main card only. Other cards carry none. Max 2 elevation
  levels (card, and bottom sheet/modal).
- Bottom bar: a white pill with side margins, radius `full` and `shadow.card`.
  It stays in the layout flow below the content (it does not float over it).
  The active tab sits on `primaryTint` with icon and text in `primary`.
- **60 px and 16 px still hold.** The mockups use touch areas of 44 px and
  text of 11 to 13 px; the app keeps 60 px targets and 16 px for anything
  read (the 12 px caption is for non-essential legends only).

## Mandatory component states

Every interactive component ships with ALL of: default, pressed, disabled,
and focus-visible on web. Every data view ships with: loading (skeleton),
empty (helpful message + action), error (with Retry, never a crash), and
long-content (text 3× expected length must not break layout). The mockups
are static: these states are not in them and must be added anyway.

Screens that act offline (status changes, POD, incidents) also show a
**pending sync** state.

## Responsive

It is a phone app, portrait only. Viewports to verify: **393×852** (the
mockup frame) and **360×800** (small Android). No tablet or desktop layouts.
Rules: no horizontal scroll; **touch targets ≥ 60×60px** (stricter than the
usual 44: the driver may be wearing gloves or in a moving cab); the primary
action reachable without scrolling.

## Accessibility (hard requirements; axe-core enforces most on web)

- Contrast per the color rules above.
- Every input has a label; every image has an accessibility label;
  icon-only buttons have `accessibilityLabel`.
- Pressables declare `accessibilityRole="button"`.
- Status changes the driver did not trigger use `accessibilityLiveRegion`.
- No information conveyed by color alone.

## Heuristic review questions (ui-reviewer, no-mockup mode)

1. Is there exactly ONE clear primary action per screen?
2. Do all spacings come from the scale, and do equal relationships have equal
   spacing?
3. Is everything that can be aligned actually aligned (edges, baselines)?
4. Is the visual hierarchy right? Is the most important element also the
   most prominent?
5. Do all mandatory states exist and look intentional (including pending
   sync where it applies)?
6. At 360px: no overflow, no horizontal scroll, targets ≥ 60px, essential
   text ≥ 16px?
7. Does any text truncate, overlap or escape its container with real-length
   content (long addresses, long names)?
8. Would this screen look coherent next to the mockups in `docs/mockups/`
   (same tokens, same radius, same spacing rhythm)?
9. Could a driver use it in one glance and one tap, in sunlight?
