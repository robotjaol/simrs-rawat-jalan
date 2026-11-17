// strip characters used by PostgREST filters
export function safeSearch(value: string | undefined) {
  return (value ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
}

export function pageNumber(value: string | undefined) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}
