import Link from "next/link";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { MasterEntity } from "@/lib/master";

export function MasterForm({
  entity,
  action,
  record,
}: {
  entity: MasterEntity;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  record?: Record<string, unknown>;
}) {
  return (
    <ActionForm action={action} className="grid gap-4 md:grid-cols-2">
      {entity.fields.map((field) => {
        const value = record ? record[field.name] : undefined;
        if (field.type === "checkbox") {
          return (
            <CheckboxField
              key={field.name}
              name={field.name}
              label={field.label}
              defaultChecked={record ? Boolean(value) : true}
              hint={field.help}
              className="md:col-span-2"
            />
          );
        }
        if (field.type === "select") {
          return (
            <SelectField
              key={field.name}
              name={field.name}
              label={field.label}
              required={field.required}
              options={field.options ?? []}
              defaultValue={value == null ? undefined : String(value)}
              hint={field.help}
            />
          );
        }
        return (
          <Field
            key={field.name}
            name={field.name}
            label={field.label}
            required={field.required}
            hint={field.help}
            inputMode={field.type === "number" ? "decimal" : undefined}
            step={field.step}
            defaultValue={value == null ? undefined : (value as string | number)}
          />
        );
      })}
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <SubmitButton>{record ? "Simpan perubahan" : "Simpan data"}</SubmitButton>
        <Link href={`/admin/master/${entity.key}`} className={buttonClass("secondary")}>
          Kembali ke daftar
        </Link>
      </div>
    </ActionForm>
  );
}
