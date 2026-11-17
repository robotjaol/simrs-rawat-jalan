// allergy class to generic names
const ALLERGY_CLASSES: Record<string, string[]> = {
  penisilin: ["amoxicillin", "ampicillin", "penicillin", "cloxacillin"],
  penicillin: ["amoxicillin", "ampicillin", "penicillin", "cloxacillin"],
  sulfa: ["sulfametoksazol", "cotrimoxazole", "trimetoprim"],
  nsaid: ["ibuprofen", "asam mefenamat", "diklofenak", "ketorolac", "aspirin"],
  aspirin: ["aspirin", "ibuprofen", "asam mefenamat", "diklofenak"],
  parasetamol: ["paracetamol"],
  paracetamol: ["paracetamol"],
  sefalosporin: ["cefadroxil", "cefixime", "ceftriaxone", "cefuroxime"],
  makrolida: ["azithromycin", "erythromycin", "clarithromycin"],
  kuinolon: ["ciprofloxacin", "levofloxacin"],
};

function normalize(text: string) {
  return text.toLowerCase().trim();
}

// returns the allergy that matches
export function findAllergyConflict(allergies: string[], medicineName: string, genericName: string | null) {
  const haystack = normalize(`${medicineName} ${genericName ?? ""}`);
  for (const allergy of allergies) {
    const key = normalize(allergy);
    if (key === "") continue;
    if (haystack.includes(key)) return allergy;
    const members = ALLERGY_CLASSES[key] ?? [];
    if (members.some((member) => haystack.includes(member))) return allergy;
  }
  return null;
}

export function parseAllergies(text: string | null | undefined) {
  return (text ?? "")
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
