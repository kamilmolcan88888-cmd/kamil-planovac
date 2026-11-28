/** Result of a form server action. Error values are i18n keys under "errors.*". */
export type ActionState = {
  ok?: boolean;
  errors?: Record<string, string>;
  formError?: string;
  /** Submitted values, echoed back so React's form reset keeps what the user typed. */
  values?: Record<string, string>;
};

export const initialState: ActionState = {};

const SECRET_FIELDS = new Set(["password"]);

export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

/** Failed result that keeps the user's input (never echoes passwords). */
export function failed(fd: FormData, result: Omit<ActionState, "values">): ActionState {
  const values = formObject(fd);
  for (const k of SECRET_FIELDS) delete values[k];
  return { ...result, values };
}
