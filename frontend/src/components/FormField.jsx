import { useId } from 'react';

export default function FormField({ label, hint, error, id, 'aria-describedby': describedBy, ...inputProps }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const description = [describedBy, hintId, errorId].filter(Boolean).join(' ');
  return (
    <div className="form-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...inputProps}
        id={inputId}
        aria-describedby={description || undefined}
        aria-invalid={error ? true : inputProps['aria-invalid']}
      />
      {hint && <p id={hintId} className="form-hint">{hint}</p>}
      {error && <p id={errorId} className="form-error">{error}</p>}
    </div>
  );
}
