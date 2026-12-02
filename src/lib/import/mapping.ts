/**
 * Column mapping for customer imports. Pure and shared by the browser
 * (instant preview) and the server (authoritative re-validation).
 */
import { customerInputSchema, type CustomerData } from "@/lib/validation/customer";

export const IMPORT_TARGETS = {
  ignore: "Don't import",
  firstName: "First name",
  lastName: "Last name",
  fullName: "Full name",
  phone: "Phone",
  email: "Email",
  country: "Country (2-letter code)",
  birthday_iso: "Birthday (YYYY-MM-DD)",
  birthday_dmy: "Birthday (DD/MM/YYYY or DD/MM)",
  birthday_mdy: "Birthday (MM/DD/YYYY or MM/DD)",
  category: "Category",
  source: "Source",
  tags: "Tags (comma-separated)",
  smsMarketingConsent: "SMS marketing consent (yes/no)",
  note: "Note",
} as const;

export type ImportTarget = keyof typeof IMPORT_TARGETS | `custom:${string}`;

const HEADER_GUESSES: [RegExp, ImportTarget][] = [
  [/^(first[\s_-]*name|given[\s_-]*name|firstname)$/i, "firstName"],
  [/^(last[\s_-]*name|surname|family[\s_-]*name|lastname)$/i, "lastName"],
  [/^(name|full[\s_-]*name|customer[\s_-]*name|client)$/i, "fullName"],
  [/(phone|mobile|msisdn|tel|whatsapp|contact[\s_-]*number)/i, "phone"],
  [/e-?mail/i, "email"],
  [/^country$/i, "country"],
  [/(birthday|birth[\s_-]*date|dob|date[\s_-]*of[\s_-]*birth)/i, "birthday_dmy"],
  [/^(category|type|segment)$/i, "category"],
  [/^(source|channel|how[\s_-]*did)/i, "source"],
  [/^tags?$/i, "tags"],
  [/(consent|opt[\s_-]*in|marketing)/i, "smsMarketingConsent"],
  [/^(note|notes|comment|comments)$/i, "note"],
];

export function guessMapping(headers: string[], customFieldKeys: { key: string; label: string }[] = []): Record<string, ImportTarget> {
  const used = new Set<ImportTarget>();
  const mapping: Record<string, ImportTarget> = {};
  for (const h of headers) {
    const header = h.trim();
    const custom = customFieldKeys.find((f) => f.label.toLowerCase() === header.toLowerCase() || f.key === header.toLowerCase());
    let target: ImportTarget = custom ? `custom:${custom.key}` : "ignore";
    if (!custom) {
      for (const [re, t] of HEADER_GUESSES) {
        if (re.test(header) && !used.has(t)) {
          target = t;
          break;
        }
      }
    }
    if (target !== "ignore") used.add(target);
    mapping[h] = target;
  }
  return mapping;
}

function parseBirthday(raw: string, kind: "iso" | "dmy" | "mdy"): { month: number; day: number; year?: number } | null {
  const s = raw.trim();
  if (!s) return null;
  if (kind === "iso") {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null;
  }
  const parts = s.split(/[/.\-\s]+/).map(Number);
  if (parts.length < 2 || parts.some((p) => !Number.isFinite(p))) return null;
  const [a, b, c] = parts;
  const day = kind === "dmy" ? a : b;
  const month = kind === "dmy" ? b : a;
  const year = c !== undefined ? (c < 100 ? 1900 + c : c) : undefined;
  return { month, day, year };
}

function parseConsent(raw: string): "granted" | "withdrawn" | "unknown" {
  const v = raw.trim().toLowerCase();
  if (["yes", "y", "true", "1", "granted", "opted in", "opt-in", "subscribed"].includes(v)) return "granted";
  if (["no", "n", "false", "0", "withdrawn", "opted out", "opt-out", "unsubscribed", "stop"].includes(v)) return "withdrawn";
  return "unknown";
}

export type MappedRow =
  | { ok: true; data: CustomerData }
  | { ok: false; errors: { field: string; message: string }[] };

/** Convert one raw spreadsheet row into validated customer input. */
export function mapRow(row: Record<string, unknown>, mapping: Record<string, ImportTarget>): MappedRow {
  const input: Record<string, unknown> = { tags: [], customFields: {} };
  const errors: { field: string; message: string }[] = [];
  for (const [header, target] of Object.entries(mapping)) {
    if (target === "ignore") continue;
    const cell = row[header];
    const value = cell instanceof Date ? cell.toISOString().slice(0, 10) : cell === null || cell === undefined ? "" : String(cell).trim();
    if (!value) continue;
    if (target.startsWith("custom:")) {
      (input.customFields as Record<string, unknown>)[target.slice(7)] = value;
      continue;
    }
    switch (target) {
      case "birthday_iso":
      case "birthday_dmy":
      case "birthday_mdy": {
        const b = parseBirthday(value, target === "birthday_iso" || cell instanceof Date ? "iso" : target === "birthday_dmy" ? "dmy" : "mdy");
        if (!b) errors.push({ field: header, message: `Couldn't read birthday "${value}"` });
        else {
          input.birthMonth = b.month;
          input.birthDay = b.day;
          if (b.year) input.birthYear = b.year;
        }
        break;
      }
      case "tags":
        input.tags = value.split(/[,;|]/).map((t) => t.trim()).filter(Boolean).slice(0, 30);
        break;
      case "smsMarketingConsent":
        input.smsMarketingConsent = parseConsent(value);
        break;
      default:
        input[target] = value;
    }
  }
  const parsed = customerInputSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors.push({ field: issue.path.join(".") || "row", message: issue.message });
  }
  if (errors.length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, data: parsed.data };
}
