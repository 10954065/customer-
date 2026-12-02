import { parsePhoneNumberFromString, type CountryCode, isSupportedCountry } from "libphonenumber-js";

export type PhoneResult =
  | { ok: true; e164: string; country: string | undefined }
  | { ok: false; error: string };

/**
 * Normalise a phone number to E.164 using international validation.
 * `defaultCountry` (ISO alpha-2) is used for national-format numbers,
 * e.g. "024 412 3456" with GH -> "+233244123456".
 */
export function normalizePhone(raw: string, defaultCountry?: string | null): PhoneResult {
  const input = raw.trim();
  if (!input) return { ok: false, error: "Phone number is empty" };
  const country =
    defaultCountry && isSupportedCountry(defaultCountry.toUpperCase())
      ? (defaultCountry.toUpperCase() as CountryCode)
      : undefined;
  // Accept "00" international prefix as "+".
  const prepared = input.startsWith("00") ? `+${input.slice(2)}` : input;
  const parsed = parsePhoneNumberFromString(prepared, country);
  if (!parsed) return { ok: false, error: "Not a recognisable phone number" };
  if (!parsed.isValid()) return { ok: false, error: "Phone number is not valid for its country" };
  return { ok: true, e164: parsed.number, country: parsed.country };
}

/** Provider-friendly MSISDN without "+" (e.g. Arkesel/Hubtel examples use 233XXXXXXXXX). */
export function toMsisdn(e164: string): string {
  return e164.startsWith("+") ? e164.slice(1) : e164;
}

export function formatPhoneForDisplay(e164: string | null | undefined): string {
  if (!e164) return "";
  const parsed = parsePhoneNumberFromString(e164);
  return parsed ? parsed.formatInternational() : e164;
}
