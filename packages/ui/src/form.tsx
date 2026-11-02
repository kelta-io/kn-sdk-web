import { Label as RadixLabel } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from './cn.ts';
import { useT } from './i18n.tsx';

const control =
  'w-full rounded-md border border-input-border bg-surface px-2.5 py-1 text-fg text-sm transition-[border-color,box-shadow] hover:border-ring focus-visible:border-ring placeholder:text-muted-fg disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger';

export interface InputProps extends ComponentPropsWithRef<'input'> {
  readonly testId?: string | undefined;
}

/** A text input. Keyboard: native. ARIA: label it with `Label` (`htmlFor`) or `aria-label`. */
export function Input({ className, testId, ...rest }: InputProps): ReactNode {
  return <input data-testid={testId} className={cn(control, 'h-[var(--kn-control-height)]', className)} {...rest} />;
}

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  readonly testId?: string | undefined;
}

/** A multi-line text input. Keyboard: native (Enter inserts a line). */
export function Textarea({ className, testId, ...rest }: TextareaProps): ReactNode {
  return <textarea data-testid={testId} className={cn(control, 'min-h-20', className)} {...rest} />;
}

export interface NativeSelectProps extends ComponentPropsWithRef<'select'> {
  readonly testId?: string | undefined;
}

/**
 * A native `<select>`: for short fixed lists (filters, the field dialog's Type), accessible and
 * testable as is (spec p1/11 → Record list, finding 15). Keyboard and ARIA: native.
 */
export function NativeSelect({ className, testId, ...rest }: NativeSelectProps): ReactNode {
  return (
    <select data-testid={testId} className={cn(control, 'h-[var(--kn-control-height)] py-1', className)} {...rest} />
  );
}

export interface LabelProps extends ComponentPropsWithRef<'label'> {
  readonly testId?: string | undefined;
  /** Says "required" in text, not color alone (spec p1/11 → Accessibility). */
  readonly required?: boolean;
}

/** A label (Radix Label). Clicking it focuses its control. */
export function Label({ className, testId, required = false, children, ...rest }: LabelProps): ReactNode {
  const t = useT();
  return (
    <RadixLabel.Root data-testid={testId} className={cn('font-medium text-fg text-sm', className)} {...rest}>
      {children}
      {required ? <span className="ml-1 font-normal text-muted-fg normal-case">{`(${t('ui.required')})`}</span> : null}
    </RadixLabel.Root>
  );
}

export interface FieldProps {
  /** The control's id; the label, description and error point at it. */
  readonly id: string;
  readonly label: string;
  readonly description?: string | null | undefined;
  readonly error?: string | null | undefined;
  readonly required?: boolean;
  readonly testId?: string | undefined;
  readonly className?: string;
  /** Renders the control with the ids it must carry. */
  readonly children: (aria: FieldAria) => ReactNode;
}

export interface FieldAria {
  readonly id: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: true;
  readonly 'aria-required'?: true;
}

/**
 * A labelled control with its description and error tied by `aria-describedby` (spec p1/11 →
 * Accessibility → Forms). The error is text with `role="alert"`.
 */
export function Field({
  id,
  label,
  description,
  error,
  required = false,
  testId,
  className,
  children,
}: FieldProps): ReactNode {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter((value) => value !== undefined).join(' ');
  return (
    <div data-testid={testId} className={cn('flex flex-col gap-1', className)}>
      <Label id={`${id}-label`} htmlFor={id} required={required}>
        {label}
      </Label>
      {children({
        id,
        ...(describedBy === '' ? {} : { 'aria-describedby': describedBy }),
        ...(error ? { 'aria-invalid': true as const } : {}),
        ...(required ? { 'aria-required': true as const } : {}),
      })}
      {description ? (
        <p id={descriptionId} className="text-muted-fg text-xs">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-danger text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}
