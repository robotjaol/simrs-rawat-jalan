export type Tone = "ok" | "warn" | "bad" | "neutral";

export function calcBmi(weightKg: number | null, heightCm: number | null) {
  if (!weightKg || !heightCm || heightCm <= 0) return null;
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}

export function bmiCategory(bmi: number | null) {
  if (bmi === null) return "-";
  if (bmi < 18.5) return "Kurus";
  if (bmi < 23) return "Normal";
  if (bmi < 25) return "Berat badan lebih";
  if (bmi < 30) return "Obesitas I";
  return "Obesitas II";
}

export function bloodPressureTone(systolic: number | null, diastolic: number | null): Tone {
  if (systolic === null || diastolic === null) return "neutral";
  if (systolic >= 180 || diastolic >= 120) return "bad";
  if (systolic >= 140 || diastolic >= 90) return "warn";
  if (systolic < 90 || diastolic < 60) return "warn";
  return "ok";
}

export function temperatureTone(value: number | null): Tone {
  if (value === null) return "neutral";
  if (value >= 39 || value < 35) return "bad";
  if (value >= 37.5) return "warn";
  return "ok";
}

export function spo2Tone(value: number | null): Tone {
  if (value === null) return "neutral";
  if (value < 90) return "bad";
  if (value < 95) return "warn";
  return "ok";
}

export function heartRateTone(value: number | null): Tone {
  if (value === null) return "neutral";
  if (value < 50 || value > 120) return "bad";
  if (value < 60 || value > 100) return "warn";
  return "ok";
}

export function labFlag(value: number | null, low: number | null, high: number | null) {
  if (value === null) return null;
  if (low !== null && value < low) return "rendah" as const;
  if (high !== null && value > high) return "tinggi" as const;
  return "normal" as const;
}

// Accepts Indonesian and plain decimal input
// "5,6" and "5.6" are 5.6; "150.000" and "1.234,5" use dots as thousands marks
export function parseNumber(text: string) {
  const raw = text.trim().replace(/\s/g, "");
  if (raw === "" || !/^[+-]?[\d.,]+$/.test(raw)) return null;
  let cleaned = raw;
  if (raw.includes(",")) {
    cleaned = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(raw)) {
    cleaned = raw.replace(/\./g, "");
  }
  const value = Number(cleaned);
  return Number.isNaN(value) ? null : value;
}
