import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";

/**
 * International reference data built from the runtime's Intl database and
 * libphonenumber metadata — no country is hardcoded as "the" default.
 */

export type CountryOption = { code: string; name: string; callingCode: string };

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

export const COUNTRIES: CountryOption[] = getCountries()
  .map((code) => ({
    code,
    name: regionNames?.of(code) ?? code,
    callingCode: `+${getCountryCallingCode(code as CountryCode)}`,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  return regionNames?.of(code.toUpperCase()) ?? code;
}

export const CURRENCIES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("currency");
  } catch {
    return ["GHS", "NGN", "KES", "ZAR", "USD", "EUR", "GBP"];
  }
})();

export const TIMEZONES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "Africa/Accra", "Africa/Lagos", "Europe/London", "America/New_York"];
  }
})();

/**
 * Sensible onboarding suggestions only (the user always chooses explicitly).
 * Countries not listed fall back to USD / UTC suggestions.
 */
const COUNTRY_DEFAULTS: Record<string, { currency: string; timezone: string; locale: string }> = {
  GH: { currency: "GHS", timezone: "Africa/Accra", locale: "en-GH" },
  NG: { currency: "NGN", timezone: "Africa/Lagos", locale: "en-NG" },
  KE: { currency: "KES", timezone: "Africa/Nairobi", locale: "en-KE" },
  ZA: { currency: "ZAR", timezone: "Africa/Johannesburg", locale: "en-ZA" },
  CI: { currency: "XOF", timezone: "Africa/Abidjan", locale: "fr-CI" },
  SN: { currency: "XOF", timezone: "Africa/Dakar", locale: "fr-SN" },
  TG: { currency: "XOF", timezone: "Africa/Lome", locale: "fr-TG" },
  UG: { currency: "UGX", timezone: "Africa/Kampala", locale: "en-UG" },
  RW: { currency: "RWF", timezone: "Africa/Kigali", locale: "en-RW" },
  TZ: { currency: "TZS", timezone: "Africa/Dar_es_Salaam", locale: "en-TZ" },
  GB: { currency: "GBP", timezone: "Europe/London", locale: "en-GB" },
  US: { currency: "USD", timezone: "America/New_York", locale: "en-US" },
  CA: { currency: "CAD", timezone: "America/Toronto", locale: "en-CA" },
  DE: { currency: "EUR", timezone: "Europe/Berlin", locale: "de-DE" },
  FR: { currency: "EUR", timezone: "Europe/Paris", locale: "fr-FR" },
  AE: { currency: "AED", timezone: "Asia/Dubai", locale: "en-AE" },
  IN: { currency: "INR", timezone: "Asia/Kolkata", locale: "en-IN" },
};

export function suggestedDefaultsFor(country: string): { currency: string; timezone: string; locale: string } {
  return COUNTRY_DEFAULTS[country.toUpperCase()] ?? { currency: "USD", timezone: "UTC", locale: "en" };
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function formatMoney(amount: number | string, currency: string, locale = "en"): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
