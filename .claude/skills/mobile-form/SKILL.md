---
name: mobile-form
description: Build a form in apps/mobile with React Hook Form and Zod - schema, typed fields, number input with comma decimals, submit through a mutation hook, server errors. Use when a screen collects input such as a meal, a food, a weight entry, targets or profile settings.
paths:
  - "apps/mobile/src/features/**"
---

# Forms

React Hook Form holds the form state, Zod validates, and the submit handler
calls a mutation hook from the feature's `queries.ts`. Check the installed major
versions in `apps/mobile/package.json` before using an API from memory: Zod and
`@hookform/resolvers` changed their imports between majors.

## Schema

`src/features/<feature>/schema.ts`. The form schema describes what the user
types, which is not always what the API takes: numbers arrive as text.

```ts
import { z } from 'zod';

/** Accepts "72,5" and "72.5". People here type a comma. */
const decimal = (message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .transform((value) => Number(value.replace(',', '.')))
    .refine((value) => Number.isFinite(value), 'Введіть число');

export const weightSchema = z.object({
  weightKg: decimal('Вкажіть вагу').refine((v) => v >= 20 && v <= 400, 'Перевірте значення'),
});

export type WeightFormInput = z.input<typeof weightSchema>;   // what the fields hold
export type WeightFormValues = z.output<typeof weightSchema>; // what submit receives
```

Keep the limits in step with the Pydantic `Field` constraints of the API schema.
The server still validates; the form schema exists to tell the user early.

## Component

```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';

export function WeightForm({ onDone }: { onDone: () => void }) {
  const putMetric = usePutMetric();
  const { control, handleSubmit, setError, formState } = useForm<WeightFormInput, unknown, WeightFormValues>({
    resolver: zodResolver(weightSchema),
    defaultValues: { weightKg: '' },
  });

  const onSubmit = handleSubmit(
    (values) => {
      putMetric.mutate(
        { id: newId(), body: { type: 'weight', value: values.weightKg, unit: 'kg' } },
        {
          onSuccess: () => {
            haptics.success();
            onDone();
          },
          onError: () => {
            haptics.error();
            setError('root', { message: 'Не вдалося зберегти. Спробуйте ще раз.' });
          },
        },
      );
    },
    () => haptics.error(),
  );

  return (
    <>
      <Controller
        control={control}
        name="weightKg"
        render={({ field, fieldState }) => (
          <Input
            label="Вага, кг"
            keyboardType="decimal-pad"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      {formState.errors.root && <FormError message={formState.errors.root.message} />}
      <ButtonPrimary label="Зберегти" onPress={onSubmit} loading={putMetric.isPending} />
    </>
  );
}
```

`Input`, `FormError` and `ButtonPrimary` are kit components in `@/components/ui`; check their
props there before use. `haptics` comes from `@/lib/haptics`.

## Rules

- Haptics: `haptics.success()` after a save completes, `haptics.error()` when the submit fails
  and in the second argument of `handleSubmit` (client validation failed). Fire them from the
  form's own callbacks, never from mutation defaults: a write replayed from the offline queue
  must stay silent.
- Errors are shown through `Input`, `Checkbox` and `FormError`; they fade in by themselves.
- Native inputs are controlled through `Controller`. `register` is for the web.
- Number fields use `keyboardType="decimal-pad"` and store text. Parsing happens
  in the schema, so "72," while typing is not an error.
- The submit button is disabled while the mutation is pending, so a double tap
  cannot send twice. The device-generated id covers the retry case.
- A 422 from the API means the form schema let through something the server
  rejects. Fix the schema; do not only show the server message.
- Error messages are Ukrainian and say what to do.
- The keyboard must not cover the submit button: wrap the form in the keyboard
  handling the screen already uses, and check on a small phone.

## Gotchas

- Ukrainian keyboards type a comma as the decimal separator. Grams and weight
  must accept `82,9` as well as `82.9`.
- On small phones the keyboard covers the bottom bar with the submit button.
