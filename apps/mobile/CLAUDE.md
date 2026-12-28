# Mobile app (Expo)

@AGENTS.md

The file above is Expo's own guidance for this SDK. The rest is this project's.

Expo SDK 58, React Native 0.88, Expo Router with typed routes, React Compiler
on, TypeScript strict. Run commands from `apps/mobile`.

```bash
pnpm start                # Expo dev server
pnpm typecheck            # tsc --noEmit
pnpm lint                 # expo lint
npx expo install <pkg>    # the only way to add a dependency here
```

## Structure

```
src/
  app/                 routes only: screens and _layout files, no logic
  features/<name>/     everything one feature owns
    queries.ts         TanStack Query hooks and query keys for this feature
    components/        components used only by this feature
    schema.ts          Zod schemas for this feature's forms
  components/          shared presentational components
    ui/motion-list.tsx   `MotionList`: wraps rows of `MotionView` so first-render rows do not enter
  lib/
    api.ts             the one API client, `unwrap`, `ApiError`
    query-client.ts    QueryClient defaults
    env.ts             EXPO_PUBLIC_* variables
  providers/           app-level providers
  stores/              Zustand stores: client state only
  hooks/, constants/   shared hooks and theme
    hooks/use-motion.ts  the one place that knows about Reduce Motion; timing, spring, layout presets
    hooks/use-progress.ts  a shared value that follows a state (0/1 or an index) with a spring or timing
```

## Conventions

- **Screens are thin.** A file in `src/app` composes feature components and
  hooks. Data fetching, forms and business rules live in `src/features/<name>`.
- **Server data lives in TanStack Query.** Never copy it into Zustand or
  `useState`. Zustand holds client state only: session, UI preferences, drafts.
- **All API access goes through feature hooks** built on `api` from `@/lib/api`,
  with types from `@fitness/api-client`. Never call `fetch` for the API and never
  write a request or response type by hand. See the `mobile-data-hook` skill.
- **Query keys** are exported from the feature's `queries.ts` as a `xxxKeys`
  object. Invalidate with those, never with a string literal.
- **Writes are optimistic and idempotent.** Generate the record id on the device
  (`expo-crypto` `randomUUID`), create with `PUT`, update the cache in
  `onMutate`, roll back in `onError`. A meal logged without network must not be lost.
- **Forms** use React Hook Form with a Zod schema and `zodResolver`. See the `mobile-form` skill.
- **Dates.** Send `local_date` (the user's calendar day, `YYYY-MM-DD`) together
  with the ISO timestamp for anything grouped by day.
- **Roles.** The same app serves client and coach. Decide what to show from
  `useMe().data.is_coach` and the relationship data, never from a locally stored flag.
  The one local choice is which app a coach looks at (`stores/app-mode-store.ts`): it counts
  only while `is_coach` is true and grants nothing.
- **React Compiler is on.** Do not add `useMemo`, `useCallback` or `React.memo`
  by default. Add one only with a measured reason, and say the reason in a comment.
- **Imports** use the `@/` alias for `src`. No relative imports that climb out of a feature.
- **Styling** uses the design tokens from `@/theme` (`src/theme/tokens.ts`,
  mirrored from Figma) and the UI kit in `@/components/ui`. Text goes through
  `AppText`. No hard-coded colours, font sizes or spacing in components.
  `src/constants/theme.ts` is the Expo template's and goes away with it.
- **Motion** only through the kit: `PressableScale` for anything pressable and `MotionView`
  for rows and messages that enter, leave or move, with the tokens from `@/theme` (`motion.ts`).
  No raw `Pressable`, `Animated` or `react-native-reanimated` import in `src/features` (use
  `PressableScale`, `MotionView`, `MotionList`, `useProgress`), and no duration, spring or delay literal
  outside `src/theme` (lint enforces the last: numbers in `duration`/`delay`/`damping`/`stiffness`/`mass`
  properties and calls, `withDelay`, `setTimeout`, `setInterval`). System Reduce Motion goes through `useMotion`
  (`@/hooks/use-motion`); a component never reads it itself. Haptics only through `@/lib/haptics`.
- **Charts** are drawn with views from the kit and tokens, no chart library (decided in S4-2):
  the frames show plain bars with a target line (`features/stats/components/kcal-bars.tsx`), and a
  library would bring its own look, a native dependency or an SVG layer for that. Reconsider only
  when a frame needs axes, zoom or a curve; then pick one library and record it here.
- **Text shown to users is Ukrainian.** Keep strings in the feature, ready to be
  moved to an i18n file. Code, comments and identifiers are English.
- **No secrets in the app.** Only `EXPO_PUBLIC_*` variables, read through `@/lib/env`.

## Native code

No `ios/` or `android/` folders are committed. Native configuration goes in
`app.json` and config plugins. A library with native code needs a development
build, not Expo Go: Firebase Authentication (`@react-native-firebase/auth`) is the first such library.

## Done means

`pnpm typecheck` and `pnpm lint` pass, the screen handles loading, empty, error
and offline states, and it was reviewed by the `mobile-reviewer` agent.
