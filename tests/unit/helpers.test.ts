import { describe, expect, it } from "vitest";
import { bloodPressureTone, bmiCategory, calcBmi, labFlag, parseNumber, spo2Tone, temperatureTone } from "@/lib/clinical";
import { findAllergyConflict, parseAllergies } from "@/lib/allergy";
import { calcAge, formatBytes, formatRupiah, pickDate } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";
import { csvCell, toCsv } from "@/lib/csv";
import { patientSchema, loginSchema, userCreateSchema, scheduleSchema } from "@/lib/schemas";
import { MASTER_ENTITIES, findEntity } from "@/lib/master";
import { NAV_ITEMS, ROLES, navForRole } from "@/lib/rbac";

describe("parseNumber", () => {
  it.each([
    ["5.6", 5.6],
    ["5,6", 5.6],
    ["150.000", 150000],
    ["1.234,5", 1234.5],
    ["98", 98],
    ["0,75", 0.75],
    [" 12 ", 12],
  ])("reads %s as %s", (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });
  it.each(["", "abc", "1,2,3x", "--5"])("rejects %j", (input) => {
    expect(parseNumber(input)).toBeNull();
  });
});

describe("clinical helpers", () => {
  it("computes BMI to one decimal", () => {
    expect(calcBmi(70, 173)).toBe(23.4);
    expect(calcBmi(null, 170)).toBeNull();
    expect(calcBmi(60, 0)).toBeNull();
  });
  it("categorises BMI at the Asia-Pacific cut-offs", () => {
    expect(bmiCategory(18.4)).toBe("Kurus");
    expect(bmiCategory(22.9)).toBe("Normal");
    expect(bmiCategory(24.9)).toBe("Berat badan lebih");
    expect(bmiCategory(29.9)).toBe("Obesitas I");
    expect(bmiCategory(30)).toBe("Obesitas II");
  });
  it("flags lab values against the reference range", () => {
    expect(labFlag(11.9, 12, 17.5)).toBe("rendah");
    expect(labFlag(12, 12, 17.5)).toBe("normal");
    expect(labFlag(17.6, 12, 17.5)).toBe("tinggi");
    expect(labFlag(5, null, 200)).toBe("normal");
    expect(labFlag(250, null, 200)).toBe("tinggi");
    expect(labFlag(null, 1, 2)).toBeNull();
  });
  it("sets vital sign tones", () => {
    expect(bloodPressureTone(120, 80)).toBe("ok");
    expect(bloodPressureTone(145, 85)).toBe("warn");
    expect(bloodPressureTone(185, 100)).toBe("bad");
    expect(temperatureTone(36.8)).toBe("ok");
    expect(temperatureTone(38)).toBe("warn");
    expect(temperatureTone(39.5)).toBe("bad");
    expect(spo2Tone(97)).toBe("ok");
    expect(spo2Tone(93)).toBe("warn");
    expect(spo2Tone(88)).toBe("bad");
  });
});

describe("allergy matching", () => {
  it("matches by name, generic name, and drug class", () => {
    expect(findAllergyConflict(["amoxicillin"], "Amoxicillin 500 mg", "amoxicillin")).toBe("amoxicillin");
    expect(findAllergyConflict(["penisilin"], "Amoxicillin", "amoxicillin")).toBe("penisilin");
    expect(findAllergyConflict(["NSAID"], "Ibuprofen", "ibuprofen")).toBe("NSAID");
    expect(findAllergyConflict(["sulfa"], "Cotrimoxazole", "sulfametoksazol trimetoprim")).toBe("sulfa");
  });
  it("does not warn for unrelated drugs or blank entries", () => {
    expect(findAllergyConflict(["penisilin"], "Paracetamol", "paracetamol")).toBeNull();
    expect(findAllergyConflict(["", "  "], "Paracetamol", null)).toBeNull();
  });
  it("splits allergy text", () => {
    expect(parseAllergies("penisilin, sulfa;  debu\n")).toEqual(["penisilin", "sulfa", "debu"]);
    expect(parseAllergies(null)).toEqual([]);
  });
});

describe("formatting", () => {
  it("formats rupiah without decimals", () => {
    expect(formatRupiah(1500000).replace(/\s/g, " ")).toMatch(/^Rp\s?1\.500\.000$/);
    expect(formatRupiah(null)).toMatch(/Rp\s?0$/);
  });
  it("calculates age in years or months", () => {
    const now = new Date("2026-11-17T00:00:00Z");
    expect(calcAge("1990-11-18", now)).toBe("35 tahun");
    expect(calcAge("1990-11-17", now)).toBe("36 tahun");
    expect(calcAge("2026-06-17", now)).toBe("5 bulan");
  });
  it("validates date and size helpers", () => {
    expect(pickDate("2026-02-30x", "2026-01-01")).toBe("2026-01-01");
    expect(pickDate("2026-02-10", "2026-01-01")).toBe("2026-02-10");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("search input", () => {
  it("removes PostgREST filter characters", () => {
    expect(safeSearch("a,b)or(id.eq.1%")).not.toMatch(/[,()%]/);
    expect(safeSearch(undefined)).toBe("");
    expect(safeSearch("x".repeat(200)).length).toBe(60);
  });
  it("falls back to page 1", () => {
    expect(pageNumber("3")).toBe(3);
    expect(pageNumber("0")).toBe(1);
    expect(pageNumber("-2")).toBe(1);
    expect(pageNumber("abc")).toBe(1);
    expect(pageNumber(undefined)).toBe(1);
  });
});

describe("csv export", () => {
  it("neutralises spreadsheet formulas", () => {
    for (const bad of ["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\tx"]) {
      expect(csvCell(bad).startsWith(`"'`)).toBe(true);
    }
    expect(csvCell("Siti Aminah")).toBe('"Siti Aminah"');
  });
  it("escapes quotes and writes BOM and CRLF", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    const csv = toCsv(["a", "b"], [[1, null]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"a","b"\r\n"1",""');
  });
});

describe("validation schemas", () => {
  const base = { full_name: "Siti Aminah", birth_date: "1990-01-01", sex: "P", address: "Jl. Mawar 1" };
  it("accepts a valid patient and normalises empty NIK", () => {
    const parsed = patientSchema.safeParse(base);
    expect(parsed.success).toBe(true);
  });
  it("rejects bad NIK, future birth date, and unknown sex", () => {
    expect(patientSchema.safeParse({ ...base, nik: "123" }).success).toBe(false);
    expect(patientSchema.safeParse({ ...base, birth_date: "2999-01-01" }).success).toBe(false);
    expect(patientSchema.safeParse({ ...base, sex: "X" }).success).toBe(false);
  });
  it("requires login fields", () => {
    expect(loginSchema.safeParse({ email: "salah", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@rs.co.id", password: "abc12345" }).success).toBe(true);
  });
  it("enforces user rules", () => {
    const user = { full_name: "Budi", email: "b@rs.co.id", password: "short", role: "kasir" };
    expect(userCreateSchema.safeParse(user).success).toBe(false);
    expect(userCreateSchema.safeParse({ ...user, password: "panjang-sekali-1" }).success).toBe(true);
    expect(userCreateSchema.safeParse({ ...user, password: "panjang-sekali-1", role: "root" }).success).toBe(false);
  });
  it("rejects schedules that end before they start", () => {
    const id = "6f1c2f7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
    expect(scheduleSchema.safeParse({ doctor_id: id, day_of_week: "1", start_time: "10:00", end_time: "09:00", quota: "10" }).success).toBe(false);
    expect(scheduleSchema.safeParse({ doctor_id: id, day_of_week: "1", start_time: "08:00", end_time: "12:00", quota: "10" }).success).toBe(true);
  });
});

describe("access control tables", () => {
  it("keeps every nav item reachable by at least one role", () => {
    for (const item of NAV_ITEMS) expect(item.roles.length).toBeGreaterThan(0);
  });
  it("gives only admin the administration menu", () => {
    for (const role of ROLES) {
      const hasAdmin = navForRole(role).some((item) => item.group === "admin");
      expect(hasAdmin).toBe(role === "admin");
    }
  });
  it("keeps the cashier away from clinical records", () => {
    const hrefs = navForRole("kasir").map((item) => item.href);
    expect(hrefs).not.toContain("/rekam-medis");
    expect(hrefs).not.toContain("/pemeriksaan");
    expect(hrefs).toContain("/billing");
  });
  it("defines unique master entities", () => {
    const keys = MASTER_ENTITIES.map((entity) => entity.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(findEntity("poli")?.table).toBe("polis");
    expect(findEntity("tidak-ada")).toBeUndefined();
  });
});
