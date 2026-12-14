import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Card, Field, Spinner } from './ui.jsx';
import { inputClass } from './styles.js';
import { formatInterval } from '../utils/format.js';
import { EMPTY_MONITOR } from './monitorDefaults.js';

const INTERVALS = [30, 60, 120, 300, 600, 1800, 3600];

const number = (label, min, max) =>
  z
    .number({ invalid_type_error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

// Mirrors server/src/validators/monitor.validators.js. The server still checks
// everything (including blocking private addresses); this just gives faster feedback.
const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60, 'Name must be at most 60 characters'),
  url: z
    .string()
    .trim()
    .min(1, 'URL is required')
    .url('Enter a valid URL, e.g. https://example.com/health')
    .refine((v) => /^https?:\/\//i.test(v), 'URL must start with http:// or https://'),
  method: z.enum(['GET', 'HEAD']),
  intervalSec: number('Interval', 30, 3600),
  timeoutMs: number('Timeout', 1000, 30000),
  expectedStatus: number('Expected status', 100, 599),
  failureThreshold: number('Failure threshold', 1, 10),
});

// Form inputs give strings; turn number fields into numbers ('' becomes NaN so
// Zod reports "must be a number" instead of silently using 0).
const asNumber = { setValueAs: (v) => (v === '' ? NaN : Number(v)) };

export default function MonitorForm({
  defaultValues = EMPTY_MONITOR,
  submitLabel,
  onSubmit,
  onCancel,
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues });

  const submit = async (values) => {
    try {
      await onSubmit(values);
    } catch (err) {
      // The server's validation errors come back as [{ field, message }].
      const fieldErrors = err.details?.filter((d) => d.field in values) ?? [];
      // Move focus to the first field the server rejected, so keyboard and
      // screen-reader users land on the problem (Code0 review, activity 5).
      fieldErrors.forEach((d, i) =>
        setError(d.field, { message: d.message }, { shouldFocus: i === 0 }),
      );
      if (fieldErrors.length === 0) setError('root.server', { message: err.message });
    }
  };

  const inputProps = (name) => ({
    id: name,
    className: inputClass,
    'aria-invalid': errors[name] ? 'true' : 'false',
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  });

  return (
    <Card>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Name" error={errors.name?.message}>
            <input {...inputProps('name')} placeholder="Production API" {...register('name')} />
          </Field>
          <Field
            id="url"
            label="URL"
            error={errors.url?.message}
            hint="A public http(s) address. Local and private network addresses are not allowed."
          >
            <input
              {...inputProps('url')}
              type="url"
              placeholder="https://example.com/health"
              {...register('url')}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="intervalSec" label="Check every" error={errors.intervalSec?.message}>
            <select {...inputProps('intervalSec')} {...register('intervalSec', asNumber)}>
              {INTERVALS.map((s) => (
                <option key={s} value={s}>
                  {formatInterval(s)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="method" label="Method" error={errors.method?.message}>
            <select {...inputProps('method')} {...register('method')}>
              <option value="GET">GET</option>
              <option value="HEAD">HEAD</option>
            </select>
          </Field>
          <Field id="expectedStatus" label="Expected status" error={errors.expectedStatus?.message}>
            <input
              {...inputProps('expectedStatus')}
              type="number"
              {...register('expectedStatus', asNumber)}
            />
          </Field>
          <Field id="timeoutMs" label="Timeout (ms)" error={errors.timeoutMs?.message}>
            <input
              {...inputProps('timeoutMs')}
              type="number"
              step="500"
              {...register('timeoutMs', asNumber)}
            />
          </Field>
          <Field
            id="failureThreshold"
            label="Failures before down"
            error={errors.failureThreshold?.message}
            hint="Failed checks in a row before an incident opens."
          >
            <input
              {...inputProps('failureThreshold')}
              type="number"
              {...register('failureThreshold', asNumber)}
            />
          </Field>
        </div>

        {errors.root?.server && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {errors.root.server.message}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Spinner className="h-4 w-4 text-white" />}
            {submitLabel}
          </Button>
        </div>
      </form>
    </Card>
  );
}
