// Safe to import from client components
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  extra?: Record<string, unknown>;
};

export const initialState: ActionState = { ok: false };
