import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteSchedule, saveSchedule } from "@/app/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { ActionForm, ConfirmAction, Field, SelectField, SubmitButton } from "@/components/form";
import { DAY_NAMES } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Jadwal dokter" };

type ScheduleRow = {
  id: string;
  doctor_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  quota: number;
};

export default async function SchedulePage() {
  await requireSession(["admin"]);
  const supabase = await createClient();
  const [{ data: doctors }, { data: schedules }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,specialization,is_active").eq("role", "dokter").eq("is_active", true).order("full_name"),
    supabase.from("doctor_schedules").select("*").order("day_of_week").order("start_time"),
  ]);
  const doctorList = (doctors ?? []) as Pick<Profile, "id" | "full_name" | "specialization" | "is_active">[];
  const rows = (schedules ?? []) as ScheduleRow[];
  const nameOf = new Map(doctorList.map((doctor) => [doctor.id, doctor.full_name]));
  const clock = (value: string) => value.slice(0, 5);

  return (
    <>
      <PageHeader
        title="Jadwal dokter"
        description="Jadwal praktik menentukan dokter yang dapat dipilih saat registrasi dan batas kuota pasien per hari."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          {rows.length === 0 ? (
            <EmptyState title="Belum ada jadwal" description="Tambahkan jadwal praktik dokter dari formulir di samping." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Dokter</Th>
                  <Th>Hari</Th>
                  <Th>Jam praktik</Th>
                  <Th>Kuota</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((row) => {
                  const doctorName = nameOf.get(row.doctor_id) ?? "Dokter nonaktif";
                  return (
                    <Tr key={row.id}>
                      <Td className="font-medium">{doctorName}</Td>
                      <Td>{DAY_NAMES[row.day_of_week]}</Td>
                      <Td className="tabular">
                        {clock(row.start_time)} sampai {clock(row.end_time)}
                      </Td>
                      <Td className="tabular">{row.quota} pasien</Td>
                      <Td className="text-right">
                        <ConfirmAction
                          action={deleteSchedule.bind(null, row.id)}
                          trigger="Hapus"
                          title={`Hapus jadwal ${doctorName} hari ${DAY_NAMES[row.day_of_week]}?`}
                          description="Pasien yang sudah terdaftar tidak terpengaruh, tetapi dokter tidak dapat dipilih lagi pada hari itu."
                          confirmLabel="Hapus jadwal"
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Card>
          <CardHeader title="Tambah jadwal" description="Satu dokter dapat memiliki beberapa sesi dalam sehari." />
          <CardBody>
            <ActionForm action={saveSchedule} className="grid gap-4">
              <SelectField
                name="doctor_id"
                label="Dokter"
                required
                options={doctorList.map((doctor) => ({
                  value: doctor.id,
                  label: doctor.specialization ? `${doctor.full_name} (${doctor.specialization})` : doctor.full_name,
                }))}
              />
              <SelectField
                name="day_of_week"
                label="Hari"
                required
                options={DAY_NAMES.map((name, index) => ({ value: String(index), label: name }))}
              />
              <div className="grid grid-cols-2 gap-3">
                <Field name="start_time" label="Jam mulai" type="time" required defaultValue="08:00" />
                <Field name="end_time" label="Jam selesai" type="time" required defaultValue="12:00" />
              </div>
              <Field name="quota" label="Kuota pasien" required inputMode="numeric" defaultValue={20} hint="Registrasi ditolak bila kuota hari itu penuh." />
              <SubmitButton>Tambah jadwal</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
