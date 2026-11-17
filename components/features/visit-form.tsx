"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import { formatRupiah } from "@/lib/format";
import { registerVisit } from "@/app/actions/visits";

export type DoctorOption = {
  id: string;
  name: string;
  poliId: string;
  specialization: string | null;
  available: boolean;
  note: string;
};

type Props = {
  patientId: string;
  defaultPayerId: string | null;
  defaultMemberNo: string | null;
  polis: { id: string; name: string; fee: number }[];
  doctors: DoctorOption[];
  payers: { id: string; name: string; coverage: number; requiresMember: boolean }[];
};

export function VisitForm({ patientId, defaultPayerId, defaultMemberNo, polis, doctors, payers }: Props) {
  const [poliId, setPoliId] = useState("");
  const [payerId, setPayerId] = useState(defaultPayerId ?? "");

  const poli = polis.find((item) => item.id === poliId);
  const payer = payers.find((item) => item.id === payerId);
  const poliDoctors = doctors.filter((doctor) => doctor.poliId === poliId);

  return (
    <ActionForm action={registerVisit} className="space-y-4">
      <input type="hidden" name="patient_id" value={patientId} />
      <SelectField
        name="poli_id"
        label="Poli tujuan"
        required
        options={polis.map((item) => ({ value: item.id, label: item.name }))}
        onValueChange={setPoliId}
      />
      <SelectField
        key={poliId}
        name="doctor_id"
        label="Dokter"
        required
        placeholder={poliId ? "Pilih dokter" : "Pilih poli terlebih dahulu"}
        options={poliDoctors.map((doctor) => ({
          value: doctor.id,
          label: `${doctor.name}${doctor.specialization ? ` (${doctor.specialization})` : ""} | ${doctor.note}`,
        }))}
        hint={poliId && poliDoctors.length === 0 ? "Belum ada dokter aktif di poli ini. Hubungi administrator." : undefined}
      />
      <SelectField
        name="payer_id"
        label="Penjamin"
        required
        defaultValue={defaultPayerId}
        options={payers.map((item) => ({ value: item.id, label: item.name }))}
        onValueChange={setPayerId}
      />
      {payer?.requiresMember ? (
        <Field
          name="member_no"
          label={`Nomor kartu ${payer.name}`}
          required
          defaultValue={defaultMemberNo}
          hint="Wajib diisi untuk penjamin ini."
        />
      ) : null}
      <TextAreaField name="complaint" label="Keluhan utama" rows={3} hint="Ditampilkan kepada perawat dan dokter." />

      {poli ? (
        <p className="rounded-md bg-slate-soft px-4 py-3 text-sm">
          Tarif konsultasi {formatRupiah(poli.fee)}
          {payer && payer.coverage > 0 ? `, ${payer.coverage}% ditanggung ${payer.name}.` : ", dibayar pasien."}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Mendaftarkan...">Daftarkan dan ambil nomor antrean</SubmitButton>
        <Link href="/registrasi" className={buttonClass("secondary")}>
          Batal
        </Link>
      </div>
    </ActionForm>
  );
}
