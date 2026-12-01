import { useId, type ReactNode } from "react";

/** Shared class of text inputs, selects and textareas. */
export const INPUT_CLASS =
  "w-full rounded-md border border-border bg-canvas px-3 py-1.5 text-sm placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-50 aria-invalid:border-danger";

interface FormFieldProps {
  label: string;
  hint?: string;
  errors?: string[];
  required?: boolean;
  /** Receives the generated id and the accessibility attributes of the control. */
  children: (control: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}

export function FormField({ label, hint, errors, required, children }: FormFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const hasErrors = Boolean(errors?.length);

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-muted">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children({ id, "aria-invalid": hasErrors, "aria-describedby": hasErrors || hint ? messageId : undefined })}
      {hasErrors ? (
        <ul id={messageId} className="space-y-0.5 text-xs text-danger">
          {errors?.map((error) => <li key={error}>{error}</li>)}
        </ul>
      ) : (
        hint && (
          <p id={messageId} className="text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
