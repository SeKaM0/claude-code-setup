---
name: figma-screen
description: Build or update a mobile screen or UI component so it matches its frame in the project's Figma file. Use whenever a task names a screen from docs/design.md, mentions Figma or the design, or when UI work in apps/mobile needs layout, copy or styling decisions.
argument-hint: "[screen name or Figma node id]"
paths:
  - "apps/mobile/src/**"
---

# Screen from Figma

The design is the reference for layout, copy and states. `docs/design.md` has
the file key, the node id of every screen and component, and the design rules.

## 1. Find the frame

Look up `$ARGUMENTS` in the Screens table of `docs/design.md`. Note the node id
and every screen in the same flow (for example `04` and `04a` are two states of
one screen). If the screen is in the self-guided row `S*`, stop: it is out of MVP.

## 2. Read it

With the `figma` MCP server (read-only use only):

1. `get_screenshot` for the node: the target picture.
2. `get_design_context` for the node: structure, text, tokens.

If the MCP server is not connected, say so and ask the user to run `/mcp` and
authenticate `figma`. Do not guess the layout from the screen name.

## 3. Map before you write

Write a short list, then code:

- each section of the frame, top to bottom, and the component that renders it
- each instance of a design component (`Button/Primary`, `FoodRow`, ...) and the
  matching component in `src/components/ui`. Build a missing one there first,
  with the same name and props as in Figma, and reuse it from then on
- each colour, spacing and text style, as a token from `@/theme`
- each piece of data and the hook or endpoint it comes from
- states the frame does not show (loading, error, offline) and how they look,
  using the same components

## 4. Build

Follow `mobile-screen` for where files go and `mobile-data-hook` for data.

- Tokens only. No hex values, font sizes or spacing numbers inline.
- Copy exactly as in Figma, in Ukrainian. Numbers and names in the mock are
  sample data: render real data in their place.
- Images use `expo-image`. Avatars fall back to initials when there is no photo.
- Respect the safe area; bottom bars sit above it.
- Interactive elements come from the kit (`PressableScale`, `ButtonPrimary`, `Toggle`, ...) and
  get their motion from it; a feature never uses a raw `Pressable` or `Animated`.
- Glass (`expo-glass-effect`) only where the frame is translucent, behind
  `isGlassEffectAPIAvailable()`, with the plain `surface` and border as the fallback. No frame
  shows glass so far (`docs/design.md`, "Motion and effects").

## 5. Check

- `pnpm typecheck` and `pnpm lint` in `apps/mobile` pass.
- Compare against the screenshot section by section and list any difference you
  kept on purpose. You cannot run the app here, so tell the user which screen to
  open and what to compare.

## Gotchas

- `get_design_context` output is web-flavoured reference code. Translate it to
  React Native components; never paste `div`, CSS classes or absolute pixel
  positions.
- Mock data in a frame can look like real constants (`2 200 ккал`). It is not.
- Text in Figma is sometimes truncated with an ellipsis on purpose (the coach
  comment banner). Keep `numberOfLines` where the design truncates.
- The Figma MCP can be unauthenticated in a non-interactive run: say so, list what could not
  be compared, and do not guess.
- Asset URLs in `get_design_context` (figma.com/api/mcp/asset/...) may be blocked by a network
  proxy. The icons are Lucide: write the SVG into `apps/mobile/assets/icons` in the kit's style
  (24 viewBox, stroke 1.5) and register it in `components/ui/icon.tsx`.
- Some numbers in the frames are set by hand, not with a text style (the 54 pt kcal of 03, the
  22 pt title). Add a named token in `theme/tokens.ts` with a comment, never a literal size.
- On the web a `TextInput` gets the browser's focus ring. `outlineWidth: 0` does not remove it;
  `outlineStyle: 'none'` does (cast it: the React Native types allow only solid, dotted and dashed).
- In a list whose rows are direct children of a `gap` container, do not add a row margin too:
  the gaps add up (03 meal cards came out 20 pt apart instead of 12).
- The week strip on 03 and T3 shows weekday labels with icons, no day numbers since S2-8: a test or
  script that selects a day by its number finds nothing; select it by the weekday label.
