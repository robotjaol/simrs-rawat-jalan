import { ActionForm, ConfirmAction, Field, SelectField, SubmitButton, TextAreaField, CheckboxField } from "@/components/form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/badge";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { AllergyConfirm } from "@/components/features/allergy-confirm";
import { bloodPressureTone, bmiCategory, heartRateTone, spo2Tone, temperatureTone, type Tone } from "@/lib/clinical";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import { FLAG_LABEL, LAB_STATUS, RX_STATUS } from "@/lib/status";
import {
  addDiagnosis,
  addPrescriptionItem,
  addProcedure,
  cancelLabOrder,
  orderLab,
  removeDiagnosis,
  removePrescriptionItem,
  removeProcedure,
  saveSoap,
  saveVitals,
  setPrimaryDiagnosis,
} from "@/app/actions/encounters";
import { ActionButton } from "@/components/form";
import type { Encounter, Row } from "@/lib/types";


const TONE_TEXT: Record<Tone, string> = { ok: "text-ink", warn: "text-warn", bad: "text-bad", neutral: "text-ink" };

function Vital({ label, value, unit, tone = "neutral" }: { label: string; value: string | number | null; unit?: string; tone?: Tone }) {
  return (
    <div className="rounded-md border border-line px-3 py-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`tabular text-lg font-semibold ${TONE_TEXT[tone]}`}>
        {value === null || value === "" ? "-" : value}
        {value !== null && value !== "" && unit ? <span className="ml-1 text-sm font-normal text-muted">{unit}</span> : null}
      </dd>
    </div>
  );
}

export function VitalsSection({ encounter, visitId, editable }: { encounter: Encounter; visitId: string; editable: boolean }) {
  const e = encounter;
  return (
    <Card>
      <CardHeader
        title="Tanda vital"
        description={e.vitals_recorded_at ? `Dicatat ${formatDateTime(e.vitals_recorded_at)}` : "Belum dicatat. Wajib diisi sebelum dokter memulai pemeriksaan."}
      />
      <CardBody>
        {editable ? (
          <ActionForm action={saveVitals.bind(null, e.id, visitId)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field name="systolic" label="Sistolik (mmHg)" inputMode="numeric" defaultValue={e.systolic} />
              <Field name="diastolic" label="Diastolik (mmHg)" inputMode="numeric" defaultValue={e.diastolic} />
              <Field name="heart_rate" label="Nadi (kali per menit)" inputMode="numeric" defaultValue={e.heart_rate} />
              <Field name="resp_rate" label="Napas (kali per menit)" inputMode="numeric" defaultValue={e.resp_rate} />
              <Field name="temperature" label="Suhu (derajat C)" inputMode="decimal" defaultValue={e.temperature} />
              <Field name="spo2" label="SpO2 (persen)" inputMode="numeric" defaultValue={e.spo2} />
              <Field name="weight_kg" label="Berat badan (kg)" inputMode="decimal" defaultValue={e.weight_kg} />
              <Field name="height_cm" label="Tinggi badan (cm)" inputMode="decimal" defaultValue={e.height_cm} />
              <Field name="pain_scale" label="Skala nyeri (0 sampai 10)" inputMode="numeric" defaultValue={e.pain_scale} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SubmitButton>Simpan tanda vital</SubmitButton>
              {e.bmi !== null ? (
                <p className="text-sm text-muted">
                  IMT tersimpan <span className="tabular font-medium text-ink">{e.bmi}</span> ({bmiCategory(Number(e.bmi))})
                </p>
              ) : null}
            </div>
          </ActionForm>
        ) : (
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Vital
              label="Tekanan darah"
              value={e.systolic !== null ? `${e.systolic}/${e.diastolic}` : null}
              unit="mmHg"
              tone={bloodPressureTone(e.systolic, e.diastolic)}
            />
            <Vital label="Nadi" value={e.heart_rate} unit="x/menit" tone={heartRateTone(e.heart_rate)} />
            <Vital label="Napas" value={e.resp_rate} unit="x/menit" />
            <Vital label="Suhu" value={e.temperature} unit="C" tone={temperatureTone(e.temperature)} />
            <Vital label="SpO2" value={e.spo2} unit="%" tone={spo2Tone(e.spo2)} />
            <Vital label="Berat" value={e.weight_kg} unit="kg" />
            <Vital label="Tinggi" value={e.height_cm} unit="cm" />
            <Vital label="IMT" value={e.bmi !== null ? `${e.bmi} (${bmiCategory(Number(e.bmi))})` : null} />
          </dl>
        )}
      </CardBody>
    </Card>
  );
}

export function SoapSection({ encounter, visitId, editable }: { encounter: Encounter; visitId: string; editable: boolean }) {
  const e = encounter;
  if (!editable) {
    const parts: [string, string | null][] = [
      ["Subjektif (keluhan dan riwayat)", e.subjective],
      ["Objektif (pemeriksaan fisik)", e.objective],
      ["Asesmen", e.assessment],
      ["Rencana tata laksana", e.plan],
    ];
    return (
      <Card>
        <CardHeader title="Catatan SOAP" />
        <CardBody>
          <dl className="grid gap-4 md:grid-cols-2">
            {parts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="whitespace-pre-wrap">{value ?? "-"}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="Catatan SOAP" description="Asesmen wajib diisi sebelum pemeriksaan diselesaikan." />
      <CardBody>
        <ActionForm action={saveSoap.bind(null, e.id, visitId)} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <TextAreaField name="subjective" label="Subjektif (keluhan dan riwayat)" rows={4} defaultValue={e.subjective} />
            <TextAreaField name="objective" label="Objektif (pemeriksaan fisik)" rows={4} defaultValue={e.objective} />
            <TextAreaField name="assessment" label="Asesmen" rows={4} defaultValue={e.assessment} required />
            <TextAreaField name="plan" label="Rencana tata laksana" rows={4} defaultValue={e.plan} />
          </div>
          <SubmitButton>Simpan catatan SOAP</SubmitButton>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function DiagnosisSection({
  encounter,
  visitId,
  editable,
  diagnoses,
  icd,
}: {
  encounter: Encounter;
  visitId: string;
  editable: boolean;
  diagnoses: Row[];
  icd: Row[];
}) {
  return (
    <Card>
      <CardHeader title="Diagnosis (ICD-10)" description="Satu diagnosis utama wajib ada sebelum pemeriksaan diselesaikan." />
      <CardBody className="space-y-4">
        {diagnoses.length === 0 ? (
          <p className="text-sm text-muted">Belum ada diagnosis.</p>
        ) : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {diagnoses.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <span className="tabular font-semibold">{item.icd10_code}</span> {item.icd10_codes?.name}
                  {item.is_primary ? <StatusChip tone="ok" label="Utama" className="ml-2" /> : null}
                  {item.notes ? <p className="text-sm text-muted">{item.notes}</p> : null}
                </div>
                {editable ? (
                  <div className="flex flex-wrap gap-2">
                    {!item.is_primary ? (
                      <ActionButton action={setPrimaryDiagnosis.bind(null, encounter.id, visitId, item.id)}>Jadikan utama</ActionButton>
                    ) : null}
                    <ConfirmAction
                      action={removeDiagnosis.bind(null, visitId, item.id)}
                      trigger="Hapus diagnosis"
                      title={`Hapus diagnosis ${item.icd10_code}?`}
                      description={item.icd10_codes?.name}
                      confirmLabel="Hapus diagnosis"
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {editable ? (
          <ActionForm action={addDiagnosis.bind(null, encounter.id, visitId)} className="grid items-end gap-4 md:grid-cols-[2fr_2fr_auto]">
            <Field
              name="icd10"
              label="Cari kode atau nama diagnosis"
              list="icd-options"
              placeholder="Contoh: J06.9"
              required
              autoComplete="off"
            />
            <Field name="notes" label="Catatan diagnosis" />
            <div>
              <CheckboxField name="is_primary" label="Diagnosis utama" />
            </div>
            <div className="md:col-span-3">
              <SubmitButton>Tambah diagnosis</SubmitButton>
            </div>
            <datalist id="icd-options">
              {icd.map((item) => (
                <option key={item.code} value={`${item.code} ${item.name}`} />
              ))}
            </datalist>
          </ActionForm>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function ProcedureSection({
  encounter,
  visitId,
  editable,
  procedures,
  services,
}: {
  encounter: Encounter;
  visitId: string;
  editable: boolean;
  procedures: Row[];
  services: Row[];
}) {
  return (
    <Card>
      <CardHeader title="Tindakan medis" description="Tindakan otomatis masuk ke tagihan pasien." />
      <CardBody className="space-y-4">
        {procedures.length === 0 ? (
          <p className="text-sm text-muted">Belum ada tindakan.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Tindakan</Th>
                <Th>Jumlah</Th>
                <Th>Tarif</Th>
                <Th>Catatan</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {procedures.map((item) => (
                <Tr key={item.id}>
                  <Td>{item.services?.name}</Td>
                  <Td className="tabular">{item.quantity}</Td>
                  <Td className="tabular">{formatRupiah(item.unit_price)}</Td>
                  <Td>{item.notes ?? "-"}</Td>
                  <Td className="text-right">
                    {editable ? (
                      <ConfirmAction
                        action={removeProcedure.bind(null, visitId, item.id)}
                        trigger="Hapus tindakan"
                        title={`Hapus tindakan ${item.services?.name}?`}
                        description="Biaya tindakan juga dihapus dari tagihan."
                        confirmLabel="Hapus tindakan"
                      />
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {editable ? (
          <ActionForm action={addProcedure.bind(null, encounter.id, visitId)} className="grid items-end gap-4 md:grid-cols-[3fr_1fr_2fr]">
            <SelectField
              name="service_id"
              label="Tindakan"
              required
              options={services.map((item) => ({ value: item.id, label: `${item.name} | ${formatRupiah(item.price)}` }))}
            />
            <Field name="quantity" label="Jumlah" defaultValue="1" inputMode="numeric" required />
            <Field name="notes" label="Catatan" />
            <div className="md:col-span-3">
              <SubmitButton>Tambah tindakan</SubmitButton>
            </div>
          </ActionForm>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function PrescriptionSection({
  encounter,
  visitId,
  patientId,
  editable,
  prescription,
  medicines,
}: {
  encounter: Encounter;
  visitId: string;
  patientId: string;
  editable: boolean;
  prescription: Row | null;
  medicines: Row[];
}) {
  const items: Row[] = prescription?.prescription_items ?? [];
  const status = prescription ? RX_STATUS[prescription.status] : null;
  const locked = !editable || (prescription && prescription.status !== "menunggu");
  return (
    <Card>
      <CardHeader
        title="Resep obat"
        description="Resep dikirim ke farmasi setelah pemeriksaan diselesaikan."
        action={status && prescription ? <StatusChip tone={status.tone} label={`${prescription.rx_no} | ${status.label}`} /> : undefined}
      />
      <CardBody className="space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-muted">Belum ada obat pada resep.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Obat</Th>
                <Th>Jumlah</Th>
                <Th>Aturan pakai</Th>
                <Th>Stok</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {items.map((item) => {
                const short = (item.medicines?.stock ?? 0) < item.quantity;
                return (
                  <Tr key={item.id}>
                    <Td>
                      {item.medicines?.name} {item.medicines?.strength}
                    </Td>
                    <Td className="tabular">
                      {item.quantity} {item.medicines?.unit}
                    </Td>
                    <Td>{item.dosage}</Td>
                    <Td className={`tabular ${short ? "font-medium text-warn" : ""}`}>
                      {formatNumber(item.medicines?.stock)}
                      {short ? " (kurang)" : ""}
                    </Td>
                    <Td className="text-right">
                      {!locked ? (
                        <ConfirmAction
                          action={removePrescriptionItem.bind(null, visitId, item.id)}
                          trigger="Hapus obat"
                          title={`Hapus ${item.medicines?.name} dari resep?`}
                          confirmLabel="Hapus obat"
                        />
                      ) : null}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {!locked ? (
          <ActionForm
            action={addPrescriptionItem.bind(null, encounter.id, visitId, patientId, encounter.doctor_id)}
            className="grid items-end gap-4 md:grid-cols-[3fr_1fr_3fr]"
          >
            <SelectField
              name="medicine_id"
              label="Obat"
              required
              options={medicines.map((item) => ({
                value: item.id,
                label: `${item.name} ${item.strength ?? ""} | stok ${item.stock}`,
              }))}
            />
            <Field name="quantity" label="Jumlah" inputMode="numeric" required />
            <Field name="dosage" label="Aturan pakai" placeholder="3 x 1 sesudah makan" required />
            <div className="md:col-span-3">
              <AllergyConfirm />
            </div>
            <div className="md:col-span-3">
              <SubmitButton>Tambah obat ke resep</SubmitButton>
            </div>
          </ActionForm>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function LabSection({
  encounter,
  visitId,
  editable,
  orders,
  tests,
}: {
  encounter: Encounter;
  visitId: string;
  editable: boolean;
  orders: Row[];
  tests: Row[];
}) {
  const categories = Array.from(new Set(tests.map((item) => item.category)));
  return (
    <Card>
      <CardHeader title="Pemeriksaan laboratorium" description="Order dikirim langsung ke analis laboratorium dan biayanya masuk tagihan." />
      <CardBody className="space-y-5">
        {orders.length === 0 ? <p className="text-sm text-muted">Belum ada order laboratorium.</p> : null}
        {orders.map((order) => {
          const status = LAB_STATUS[order.status];
          return (
            <div key={order.id} className="rounded-md border border-line">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <span className="tabular font-semibold">{order.order_no}</span>{" "}
                  <StatusChip tone={status.tone} label={status.label} />
                  {order.clinical_note ? <p className="text-sm text-muted">Catatan klinis: {order.clinical_note}</p> : null}
                </div>
                {editable && order.status === "dipesan" ? (
                  <ConfirmAction
                    action={cancelLabOrder.bind(null, visitId, order.id)}
                    trigger="Batalkan order"
                    title={`Batalkan order ${order.order_no}?`}
                    description="Biaya pemeriksaan akan dihapus dari tagihan."
                    confirmLabel="Batalkan order"
                  />
                ) : null}
              </div>
              <Table className="rounded-none border-0 shadow-none">
                <THead>
                  <tr>
                    <Th>Pemeriksaan</Th>
                    <Th>Hasil</Th>
                    <Th>Rujukan</Th>
                    <Th>Penanda</Th>
                  </tr>
                </THead>
                <tbody>
                  {(order.lab_order_items ?? []).map((item: Row) => (
                    <Tr key={item.id}>
                      <Td>{item.lab_tests?.name}</Td>
                      <Td className="tabular">
                        {item.result_value ? `${item.result_value} ${item.unit ?? ""}` : <span className="text-muted">Belum ada hasil</span>}
                      </Td>
                      <Td>{item.ref_text ?? "-"}</Td>
                      <Td>{item.flag ? <StatusChip tone={FLAG_LABEL[item.flag].tone} label={FLAG_LABEL[item.flag].label} /> : "-"}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          );
        })}
        {editable ? (
          <ActionForm action={orderLab.bind(null, encounter.id, visitId)} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Pilih pemeriksaan</legend>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {categories.map((category) => (
                  <div key={category} className="rounded-md border border-line p-3">
                    <p className="mb-1 text-sm font-medium capitalize">{category}</p>
                    {tests
                      .filter((item) => item.category === category)
                      .map((item) => (
                        <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                          <input type="checkbox" name="test_ids" value={item.id} className="h-5 w-5 accent-accent" />
                          <span className="flex-1">{item.name}</span>
                          <span className="tabular text-muted">{formatRupiah(item.price)}</span>
                        </label>
                      ))}
                  </div>
                ))}
              </div>
            </fieldset>
            <TextAreaField name="clinical_note" label="Catatan klinis untuk laboratorium" rows={2} />
            <SubmitButton pendingLabel="Mengirim order...">Kirim order laboratorium</SubmitButton>
          </ActionForm>
        ) : null}
      </CardBody>
    </Card>
  );
}
