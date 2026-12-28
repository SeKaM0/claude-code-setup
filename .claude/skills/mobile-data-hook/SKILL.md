---
name: mobile-data-hook
description: Write TanStack Query hooks in apps/mobile on top of the generated API client - queries, query keys, and optimistic idempotent mutations that survive a dropped network. Use when a screen needs to read or write server data.
paths:
  - "apps/mobile/src/features/**"
  - "apps/mobile/src/lib/api.ts"
---

# Data hooks

All server data flows through hooks in `src/features/<feature>/queries.ts`,
built on `api` and `unwrap` from `@/lib/api`. `src/features/me/queries.ts` is
the reference.

## Before writing a hook

Find the operation in `packages/api-client/src/generated/schema.ts`. If it is
missing or shaped wrong, the API changes first (`api-client-sync`). Never write
a request or response type by hand: take them from `Schemas`.

```ts
import type { Schemas } from '@fitness/api-client';
type Meal = Schemas['MealOut'];
```

## Query keys

One exported object per feature. Keys go from general to specific so a prefix
invalidates a whole family.

```ts
export const mealKeys = {
  all: ['meals'] as const,
  day: (ownerId: string, date: string) => [...mealKeys.all, ownerId, 'day', date] as const,
};
```

Put the owner id in the key. A coach looks at many clients, and without it one
client's day would be shown for another.

## Query

```ts
export function useMealsForDay(date: string) {
  const me = useMe();
  return useQuery({
    queryKey: mealKeys.day(me.data?.id ?? '', date),
    queryFn: async () => unwrap(await api.GET('/v1/me/days/{date}', { params: { path: { date } } })),
    enabled: me.data !== undefined,
  });
}
```

`unwrap` turns an error response into a thrown `ApiError`, which is what
TanStack Query expects. `ApiError.status` tells a 404 from a 500.

## Mutation: optimistic and idempotent

A logged meal must never be lost or duplicated. Three things make that true:
the id is generated on the device, the request is a `PUT` that can be repeated,
and the cache is updated before the server answers.

A write made offline is paused, saved to device storage with the rest of the
cache, and sent when the network returns, also after an app restart. Functions
cannot be saved, so the mutation is **keyed and registered**: `registerMutation`
(`@/lib/mutations`) puts `mutationFn` and the callbacks on the QueryClient under
the key, and the hook passes only the key. After a restart the saved mutation
(key and variables) finds its function again through that key.

```ts
import type { Schemas } from '@fitness/api-client';
import { useMutation } from '@tanstack/react-query';

import { api, unwrap } from '@/lib/api';
import { registerMutation } from '@/lib/mutations';
import { queryClient } from '@/lib/query-client';

type Vars = { id: string; date: string; body: Schemas['MealIn'] };

export const mealMutations = {
  put: registerMutation<Schemas['MealOut'], Vars, { previous?: Meal[] }>(['meals', 'put'], {
    mutationFn: async ({ id, body }) =>
      unwrap(await api.PUT('/v1/me/meals/{meal_id}', { params: { path: { meal_id: id } }, body })),
    // Everything the callbacks need comes from `variables`, not from hook state:
    // after a restart there is no hook, only the key and the variables.
    onMutate: async ({ id, date, body }) => {
      const key = mealKeys.day(date);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Meal[]>(key);
      queryClient.setQueryData<Meal[]>(key, (old = []) => [
        ...old.filter((meal) => meal.id !== id),
        { ...body, id } as Meal,
      ]);
      return { previous };
    },
    onError: (_error, { date }, context) => queryClient.setQueryData(mealKeys.day(date), context?.previous),
    onSettled: (_data, _error, { date }) => queryClient.invalidateQueries({ queryKey: mealKeys.day(date) }),
  }),
};

export function usePutMeal() {
  return useMutation<Schemas['MealOut'], Error, Vars, { previous?: Meal[] }>({
    mutationKey: mealMutations.put,
  });
}

// At the call site the id is created once, before the first attempt:
// putMeal.mutate({ id: newId(), date: localDate(), body });
```

Add the feature's `queries.ts` to `src/features/mutations.ts`. It is imported
before the cache is restored; a feature missing there cannot resume its writes
after a restart. Generate the id where the user action happens (`newId()` from
`@/lib/id`), not inside `mutationFn`. A retry must reuse the same id, or it
creates a second record. The owner id in the cache key (see Query keys) must be
in `variables` too if the callbacks need it.

## Rules

- Server data never goes into Zustand or `useState`. Derive in render, or with `select`.
- Invalidate with the feature's key object, never a string literal.
- `local_date` is the user's calendar day: build it from local date parts, not
  from `toISOString()`, which is UTC and puts a late dinner on the wrong day.
- On sign-out call `queryClient.clear()`, so the next user never sees cached data.
- The cache and paused mutations are persisted (`PersistQueryClientProvider`, AsyncStorage,
  7 days). On sign-out or a 401 call `endSession()` from `@/lib/session`: it clears the
  token, the in-memory cache and the persisted copy.
- Screens use `LoadingState`, `EmptyState`, `ErrorState` from `@/components/states`; the
  offline banner is already app-wide. Numbers: `formatNumber`, `formatDecimal`,
  `parseDecimal` from `@/lib/format`; day: `localDate()` from `@/lib/dates`.

## Gotchas

- The query cache outlives the user. Clear it on sign-out, or the next account
  on the phone briefly sees the previous one's meals.
- `local_date` is the user's calendar day. Deriving it from a UTC timestamp puts
  a late dinner on the wrong day.
- A mutation with inline `mutationFn` in `useMutation` works online but is lost on
  restart: the saved mutation has no function. Always `registerMutation` + `mutationKey`.
- Callbacks that read hook state (`useMe`, a `date` prop) break after a restart.
  Put what they need in `variables`.
- In tests a bare `QueryClient` does not resume paused mutations when the network
  returns; call `client.mount()` (the provider does), and `client.clear()` at the end,
  or the long cache times keep Jest from exiting.
- `newId()` is UUID v4 (expo-crypto). The `uuid` package's v7 needs a
  `crypto.getRandomValues` polyfill in React Native; add one only if ordered ids matter.
- An optimistic write into a search cache removes its own id from the other cached lists
  first, and a rollback touches only that id, never the whole list, or results of
  other writes vanish.
- Put lists under their own sub-prefix of the query key (`['foods','list',…]`), so an
  optimistic write that patches lists never touches single-item or lookup caches.
- Writes that depend on each other offline share a `scope` on the registered defaults
  (`DIARY_SCOPE`): they run one at a time, in order, also after a restart. A write waiting
  behind another of its scope reports `isPaused` while online, so a form leaves early only
  when `isPaused` and the device is offline.
- With several queued writes of one record, an earlier write's `onError`/`onSettled` must not
  roll back or invalidate while a later one is pending; check the mutation cache first.
- A meal write also patches the day caches and week lists (`features/days/cache.ts`). Read the
  previous meal (`findCachedMeal`) before the preview goes into the detail cache, refetch the days
  only when no other meal write is pending, and re-apply pending writes in the days' `queryFn`,
  or a refetch drops queued previews.
- In a Jest test that leaves paused mutations queued, unmount and clear the mutation and query
  caches in `afterEach` before `onlineManager.setOnline(true)`; otherwise the resumed writes hit
  an unset mock and Jest hangs.
- A field the server derives from totals (`within_target`) must be recomputed in the optimistic
  patch (`shiftSummary`), with the rule copied from the API and tested on the same bounds.
- A query seeded with `initialData` from a list cache keeps that data when its own request answers
  404, and inside `QUERY_STALE_TIME` it does not request at all. Check the error before the data,
  and set `refetchOnMount: 'always'` when the detail decides access. Test it with
  `staleTime: QUERY_STALE_TIME`, not the default 0.
- A coach's reads of a client's data get their own key prefix (`client-days`), never the owner's
  (`days`): one person can be both, and the owner's optimistic patches must not reach them. Seed a
  non-empty list in the test that proves it.
- A persisted Zustand store hydrates asynchronously: a write made before hydration is overwritten
  by the default merge. Give `persist` a `merge` that keeps the newer value, and render what depends
  on the store only after `persist.hasHydrated()`.
- A disabled query keeps its cached data. When a count from another query turns the query off
  (`comment_count` 0), check the count before showing that data.
- Per-call `mutate(…, { onError })` callbacks run only for the latest call on an observer: feedback
  for an earlier write that fails later is lost. Read failures from the mutation state when writes
  can overlap.
- A pending-writes overlay on a refetched query must cover every `pending` write, paused or in
  flight, not only `isPaused`: a GET answered before the PUT is saved says the old value. Skip the
  writes whose `onSettled` already asked for the refetch, or the overlay hides a failed write's rollback.
- A toggle must not compute the next value from its prop: `onMutate` patches the cache only after
  `await cancelQueries`, so a second tap in the same frame repeats the first. Read the current value
  at tap time (cached data with the pending overlay).
- In a test, a mutation that fails with 5xx is retried with the production back-off and blocks the
  queue behind it. Use a 4xx (404 or 422) to test a rollback while a later write waits.
- In this RNTL version `renderHook` and `fireEvent` return promises. Two presses in one frame go
  through `await act(async () => { void fireEvent.press(x); void fireEvent.press(x); })`;
  `Promise.all` of two presses overlaps `act` calls and breaks later tests in the file.
