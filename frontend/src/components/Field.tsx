import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface WrapperProps {
  label?: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}

export function Field({ label, hint, error, children, htmlFor }: WrapperProps) {
  return (
    <div>
      {label ? (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1.5 text-sm font-medium text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-sm text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: ReactNode;
  error?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { label, hint, error, leading, trailing, className = '', id, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;

  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId}>
      <div className="relative">
        {leading ? (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400">
            {leading}
          </span>
        ) : null}
        <input
          {...rest}
          id={inputId}
          ref={ref}
          className={[
            'input-base',
            error ? 'input-error' : '',
            leading ? 'pl-11' : '',
            trailing ? 'pr-12' : '',
            className,
          ].join(' ')}
        />
        {trailing ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400">{trailing}</span>
        ) : null}
      </div>
    </Field>
  );
});

export interface SelectInputProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: ReactNode;
  error?: string;
}

export const SelectInput = forwardRef<HTMLSelectElement, SelectInputProps>(function SelectInput(
  { label, hint, error, className = '', id, children, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId}>
      <select
        {...rest}
        id={inputId}
        ref={ref}
        className={['input-base appearance-none pr-10', error ? 'input-error' : '', className].join(' ')}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%2364748b'%3E%3Cpath d='M5.5 7.5 10 12l4.5-4.5z'/%3E%3C/svg%3E\")",
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'right 0.85rem center',
          backgroundSize: '1.25rem',
        }}
      >
        {children}
      </select>
    </Field>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: ReactNode;
  error?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, className = '', id, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId}>
      <textarea
        {...rest}
        id={inputId}
        ref={ref}
        className={['input-base min-h-[92px] resize-y', error ? 'input-error' : '', className].join(' ')}
      />
    </Field>
  );
});
