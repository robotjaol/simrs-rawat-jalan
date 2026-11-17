import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Field, FileField, SubmitButton } from "@/components/form";
import { calcAge, formatBytes, formatDateTime } from "@/lib/format";
import { FLAG_LABEL, LAB_STATUS } from "@/lib/status";
import { completeLabOrder, deleteLabAttachment, saveLabResults, uploadLabAttachment } from "@/app/actions/lab";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Detail order laboratorium" };


export default async function LabOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile } = await requireSession(["analis_lab", "dokter", "admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("lab_orders")
    .select(
      "*, patients(full_name, medical_record_no, birth_date, sex), profiles!lab_orders_doctor_id_fkey(full_name), lab_order_items(*, lab_tests(name, category, specimen)), lab_attachments(*)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const order = data as Row;
  const items = ((order.lab_order_items ?? []) as Row[]).sort((a, b) => String(a.lab_tests?.name).localeCompare(String(b.lab_tests?.name)));
  const attachments = (order.lab_attachments ?? []) as Row[];
  const status = LAB_STATUS[order.status];
  const canWork = profile.role !== "dokter" && (order.status === "dipesan" || order.status === "diproses");
  const canUpload = profile.role !== "dokter" && order.status !== "batal";

  const signed = attachments.length
    ? await supabase.storage.from("lab-attachments").createSignedUrls(attachments.map((a) => a.file_path), 300)
    : { data: [] as { signedUrl: string; path: string | null }[] };
  const urlByPath = new Map((signed.data ?? []).map((entry) => [entry.path, entry.signedUrl]));

  return (
    <>
      <PageHeader
        title={`Order ${order.order_no}`}
        description={`${order.patients?.full_name} | ${order.patients?.medical_record_no} | ${calcAge(order.patients?.birth_date)} | dokter ${order.profiles?.full_name}`}
        actions={
          <>
            <StatusChip tone={status.tone} label={status.label} />
            <Link href="/laboratorium" className={buttonClass("secondary")}>
              Kembali ke daftar order
            </Link>
          </>
        }
      />
      {order.clinical_note ? (
        <p className="mb-4 rounded-md bg-slate-soft px-4 py-3 text-sm">
          <span className="font-semibold">Catatan klinis dokter:</span> {order.clinical_note}
        </p>
      ) : null}

      <Card>
        <CardHeader
          title="Hasil pemeriksaan"
          description={order.completed_at ? `Diverifikasi ${formatDateTime(order.completed_at)}` : "Isi angka dengan koma atau titik desimal. Penanda normal, rendah, atau tinggi dihitung otomatis."}
        />
        <CardBody>
          {canWork ? (
            <ActionForm action={saveLabResults.bind(null, order.id)} className="space-y-4">
              <div className="space-y-3">
                {items.map((item) => {
                  const numeric = item.ref_low !== null || item.ref_high !== null;
                  return (
                    <div key={item.id} className="grid items-end gap-3 rounded-md border border-line p-3 md:grid-cols-[2fr_2fr_2fr_2fr]">
                      <input type="hidden" name="item_id" value={item.id} />
                      <input type="hidden" name={`numeric_${item.id}`} value={numeric ? "1" : "0"} />
                      <div>
                        <p className="font-medium">{item.lab_tests?.name}</p>
                        <p className="text-sm text-muted">
                          Rujukan: {item.ref_text ?? "-"} {item.unit ?? ""} | Spesimen: {item.lab_tests?.specimen ?? "-"}
                        </p>
                      </div>
                      <Field
                        name={`value_${item.id}`}
                        label={`Hasil${item.unit ? ` (${item.unit})` : ""}`}
                        defaultValue={item.result_value}
                        inputMode={numeric ? "decimal" : "text"}
                        autoComplete="off"
                      />
                      <Field name={`note_${item.id}`} label="Catatan" defaultValue={item.note} />
                      <div>
                        {item.flag ? <StatusChip tone={FLAG_LABEL[item.flag].tone} label={FLAG_LABEL[item.flag].label} /> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <SubmitButton>Simpan hasil pemeriksaan</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <Table className="border-0 shadow-none">
              <THead>
                <tr>
                  <Th>Pemeriksaan</Th>
                  <Th>Hasil</Th>
                  <Th>Rujukan</Th>
                  <Th>Penanda</Th>
                  <Th>Catatan</Th>
                </tr>
              </THead>
              <tbody>
                {items.map((item) => (
                  <Tr key={item.id}>
                    <Td>{item.lab_tests?.name}</Td>
                    <Td className="tabular font-medium">{item.result_value ? `${item.result_value} ${item.unit ?? ""}` : "-"}</Td>
                    <Td>{item.ref_text ?? "-"}</Td>
                    <Td>{item.flag ? <StatusChip tone={FLAG_LABEL[item.flag].tone} label={FLAG_LABEL[item.flag].label} /> : "-"}</Td>
                    <Td>{item.note ?? "-"}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
        {canWork ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
            <p className="text-sm text-muted">Setelah seluruh hasil terisi, verifikasi agar hasil terkirim ke dokter dan tagihan dapat difinalkan.</p>
            <ConfirmAction
              action={completeLabOrder.bind(null, order.id)}
              trigger="Verifikasi dan selesaikan"
              triggerVariant="primary"
              triggerSize="md"
              title={`Verifikasi hasil order ${order.order_no}?`}
              description="Hasil akan dikunci dan tidak dapat diubah setelah diverifikasi."
              confirmLabel="Verifikasi hasil"
              variant="primary"
            />
          </div>
        ) : null}
      </Card>

      <div className="mt-6">
        <Card>
          <CardHeader title="Berkas hasil" description="PDF, PNG, atau JPG, maksimal 5 MB per berkas." />
          <CardBody className="space-y-4">
            {canUpload ? (
              <ActionForm action={uploadLabAttachment.bind(null, order.id)} className="flex flex-wrap items-end gap-3">
                <FileField name="file" label="Berkas hasil" required className="min-w-[260px] flex-1" />
                <SubmitButton pendingLabel="Mengunggah...">Unggah berkas</SubmitButton>
              </ActionForm>
            ) : null}
            {attachments.length === 0 ? (
              <p className="text-sm text-muted">Belum ada berkas yang diunggah.</p>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line">
                {attachments.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0">
                      <a href={urlByPath.get(file.file_path) ?? "#"} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-accent underline">
                        {file.file_name}
                      </a>
                      <span className="text-sm text-muted">
                        {formatBytes(file.size_bytes)} | {formatDateTime(file.created_at)}
                      </span>
                    </div>
                    {canUpload ? (
                      <ConfirmAction
                        action={deleteLabAttachment.bind(null, order.id, file.id)}
                        trigger="Hapus berkas"
                        title={`Hapus berkas ${file.file_name}?`}
                        description="Berkas akan dihapus permanen dari penyimpanan."
                        confirmLabel="Hapus berkas"
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
