import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, Field, Spinner } from './ui.jsx';
import { inputClass } from './styles.js';

// Shared by the login and register pages: a title, a list of fields and a submit button.
// Errors from the server are shown under the matching field (from error.details),
// or above the button if they aren't about one field.
export default function AuthForm({
  title,
  subtitle,
  fields,
  schema,
  submitLabel,
  onSubmit,
  footer,
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, ''])),
  });

  const submit = async (values) => {
    try {
      await onSubmit(values);
    } catch (err) {
      const fieldErrors = err.details?.filter((d) => d.field in values) ?? [];
      // Move focus to the first field the server rejected, so keyboard and
      // screen-reader users land on the problem (Code0 review, activity 5).
      fieldErrors.forEach((d, i) =>
        setError(d.field, { message: d.message }, { shouldFocus: i === 0 }),
      );
      if (fieldErrors.length === 0) setError('root.server', { message: err.message });
    }
  };

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-1 text-2xl font-bold">{title}</h1>
      <p className="mb-6 text-sm text-slate-500">{subtitle}</p>
      <Card>
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
          {fields.map(({ name, label, type = 'text', autoComplete }) => (
            <Field key={name} id={name} label={label} error={errors[name]?.message}>
              <input
                id={name}
                type={type}
                autoComplete={autoComplete}
                className={inputClass}
                aria-invalid={errors[name] ? 'true' : 'false'}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                {...register(name)}
              />
            </Field>
          ))}

          {errors.root?.server && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {errors.root.server.message}
            </p>
          )}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting && <Spinner className="h-4 w-4 text-white" />}
            {submitLabel}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-slate-600">{footer}</p>
    </div>
  );
}
