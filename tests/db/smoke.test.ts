import { describe, it, expect } from "vitest";
import { createDb } from "./harness";

describe("migrations", () => {
  it("apply cleanly", async () => {
    const db = await createDb();
    const result = await db.query<{ count: string }>("select count(*) from public.polis");
    expect(Number(result.rows[0].count)).toBe(5);
  }, 60000);
});
