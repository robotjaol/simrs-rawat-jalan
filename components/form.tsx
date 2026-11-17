"use client";

import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, buttonClass, type ButtonVariant, type ButtonSize } from "@/components/ui/button";
import { initialState, type ActionState } from "@/lib/action-state";
import { useToast } from "@/components/toast";

const FormContext = createContext<ActionState>(initialState);

export function useFormState() {
  return useContext(FormContext);
}

type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

export function ActionForm({
  action,
  children,
  className,
  successMessage,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  successMessage?: string;
}) {
  const [state, formAction] = useActionState(action, initialState);
  const { push } = useToast();
  const seen = useRef<ActionState | null>(null);

  useEffect(() => {
    if (state === initialState || seen.current === state) return;
    seen.current = state;
    if (state.ok) push("ok", state.message ?? successMessage ?? "Perubahan tersimpan.");
  }, [state, push, successMessage]);

  return (
    <FormContext.Provider value={state}>
      <form action={formAction} className={className} noValidate>
        {!state.ok && state.message ? (
          <div role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
            {state.message}
          </div>
        ) : null}
        {children}
      </form>
    </FormContext.Provider>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Menyimpan...",
  variant = "primary",
  size = "md",
  className,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-busy={pending}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
      className={buttonClass(variant, size, className)}
    >
      {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
      {pending ? pendingLabel : children}
    </button>
  );
}

type BaseProps = {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
};

function useFieldState(name: string, label: string, required?: boolean) {
  const state = useFormState();
  const [dismissed, setDismissed] = useState<ActionState | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const serverError = dismissed === state ? undefined : state.fieldErrors?.[name];
  const error = localError ?? serverError;
  const serverValue = state.values?.[name];

  const onBlur = (value: string) => {
    if (required && value.trim() === "") setLocalError(`${label} wajib diisi`);
  };
  const onFocus = () => {
    setLocalError(null);
    setDismissed(state);
  };
  return { error, serverValue, onBlur, onFocus, onChange: onFocus };
}

const CONTROL =
  "min-h-11 w-full rounded-md border bg-surface px-3 text-base text-ink placeholder:text-muted/70 read-only:bg-slate-soft";

export function Field({
  name,
  label,
  hint,
  required,
  className,
  type = "text",
  defaultValue,
  placeholder,
  inputMode,
  maxLength,
  step,
  min,
  max,
  autoComplete,
  readOnly,
  list,
}: BaseProps & {
  list?: string;
  type?: string;
  defaultValue?: string | number | null;
  placeholder?: string;
  inputMode?: "numeric" | "decimal" | "text" | "tel" | "email";
  maxLength?: number;
  step?: string;
  min?: number | string;
  max?: number | string;
  autoComplete?: string;
  readOnly?: boolean;
}) {
  const id = useId();
  const { error, serverValue, onBlur, onFocus } = useFieldState(name, label, required);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required ? <span className="text-bad"> *</span> : null}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={serverValue ?? (defaultValue ?? "")}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        step={step}
        min={min}
        max={max}
        autoComplete={autoComplete}
        readOnly={readOnly}
        list={list}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        onBlur={(event) => onBlur(event.target.value)}
        onFocus={onFocus}
        className={cn(CONTROL, error ? "border-bad" : "border-line-strong")}
      />
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextAreaField({
  name,
  label,
  hint,
  required,
  className,
  defaultValue,
  rows = 3,
  placeholder,
  readOnly,
}: BaseProps & { defaultValue?: string | null; rows?: number; placeholder?: string; readOnly?: boolean }) {
  const id = useId();
  const { error, serverValue, onBlur, onFocus } = useFieldState(name, label, required);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required ? <span className="text-bad"> *</span> : null}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={serverValue ?? (defaultValue ?? "")}
        placeholder={placeholder}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        onBlur={(event) => onBlur(event.target.value)}
        onFocus={onFocus}
        className={cn(CONTROL, "py-2", error ? "border-bad" : "border-line-strong")}
      />
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  name,
  label,
  hint,
  required,
  className,
  options,
  defaultValue,
  placeholder = "Pilih salah satu",
  onValueChange,
}: BaseProps & {
  options: { value: string; label: string }[];
  defaultValue?: string | null;
  placeholder?: string;
  onValueChange?: (value: string) => void;
}) {
  const id = useId();
  const { error, serverValue, onBlur, onFocus } = useFieldState(name, label, required);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required ? <span className="text-bad"> *</span> : null}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={serverValue ?? (defaultValue ?? "")}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        onBlur={(event) => onBlur(event.target.value)}
        onFocus={onFocus}
        onChange={(event) => {
          onFocus();
          onValueChange?.(event.target.value);
        }}
        className={cn(CONTROL, error ? "border-bad" : "border-line-strong")}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  className,
  hint,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  className?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
        <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} className="h-5 w-5 accent-accent" />
        <span>{label}</span>
      </label>
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

// one click action with toast
export function ActionButton({
  action,
  children,
  pendingLabel = "Memproses...",
  variant = "secondary",
  size = "sm",
  className,
  successMessage,
}: {
  action: () => Promise<ActionState>;
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  successMessage?: string;
}) {
  const [pending, startTransition] = useTransition();
  const { push } = useToast();
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-busy={pending}
      onClick={() => {
        if (pending) return;
        startTransition(async () => {
          const result = await action();
          if (result.ok) push("ok", result.message ?? successMessage ?? "Berhasil diproses.");
          else push("bad", result.message ?? "Tindakan belum berhasil. Coba lagi.");
        });
      }}
    >
      {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
      {pending ? pendingLabel : children}
    </Button>
  );
}

// named confirmation dialog
export function ConfirmAction({
  action,
  trigger,
  title,
  description,
  confirmLabel,
  variant = "danger",
  triggerVariant = "danger-outline",
  triggerSize = "sm",
  children,
}: {
  action: (formData: FormData) => Promise<ActionState>;
  trigger: string;
  title: string;
  description?: string;
  confirmLabel: string;
  variant?: ButtonVariant;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  children?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { push } = useToast();

  const open = () => {
    setError(null);
    dialogRef.current?.showModal();
    cancelRef.current?.focus();
  };

  return (
    <>
      <Button variant={triggerVariant} size={triggerSize} onClick={open}>
        {trigger}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="confirm-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-line-strong bg-surface p-0 text-ink shadow-soft"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            startTransition(async () => {
              const result = await action(formData);
              if (result.ok) {
                push("ok", result.message ?? "Berhasil diproses.");
                dialogRef.current?.close();
              } else {
                setError(result.message ?? "Tindakan belum berhasil. Coba lagi.");
              }
            });
          }}
        >
          <div className="px-5 py-4">
            <h2 id="confirm-title" className="text-lg font-semibold">
              {title}
            </h2>
            {description ? <p className="mt-2 text-sm text-muted">{description}</p> : null}
            {children ? <div className="mt-4">{children}</div> : null}
            {error ? (
              <p role="alert" className="mt-3 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
                {error}
              </p>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
            <button
              ref={cancelRef}
              type="button"
              className={buttonClass("secondary")}
              onClick={() => dialogRef.current?.close()}
            >
              Batal
            </button>
            <button type="submit" aria-busy={pending} className={buttonClass(variant)}>
              {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
              {pending ? "Memproses..." : confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function FileField({
  name,
  label,
  hint,
  required,
  className,
  accept = "application/pdf,image/png,image/jpeg",
}: BaseProps & { accept?: string }) {
  const id = useId();
  const { error, onFocus } = useFieldState(name, label, required);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required ? <span className="text-bad"> *</span> : null}
      </label>
      <input
        id={id}
        name={name}
        type="file"
        accept={accept}
        onFocus={onFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn(CONTROL, "py-2 file:mr-3 file:rounded-md file:border-0 file:bg-slate-soft file:px-3 file:py-1.5", error ? "border-bad" : "border-line-strong")}
      />
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
