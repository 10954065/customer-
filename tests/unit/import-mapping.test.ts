import { describe, expect, it } from "vitest";
import { guessMapping, mapRow } from "@/lib/import/mapping";

describe("import column mapping", () => {
  it("guesses common header names", () => {
    const m = guessMapping(["Name", "Mobile Number", "E-mail", "DOB", "Tags", "Opt-in"]);
    expect(m).toEqual({
      Name: "fullName",
      "Mobile Number": "phone",
      "E-mail": "email",
      DOB: "birthday_dmy",
      Tags: "tags",
      "Opt-in": "smsMarketingConsent",
    });
  });

  it("maps headers that match custom field labels", () => {
    expect(guessMapping(["Vehicle make"], [{ key: "vehicle_make", label: "Vehicle make" }])).toEqual({ "Vehicle make": "custom:vehicle_make" });
  });

  it("converts a valid row", () => {
    const r = mapRow(
      { Name: "Ama Mensah", Phone: "0244123456", DOB: "15/03/1990", Tags: "VIP, wholesale", Consent: "yes", Size: "M" },
      { Name: "fullName", Phone: "phone", DOB: "birthday_dmy", Tags: "tags", Consent: "smsMarketingConsent", Size: "custom:size" },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.birthMonth).toBe(3);
      expect(r.data.birthDay).toBe(15);
      expect(r.data.tags).toEqual(["VIP", "wholesale"]);
      expect(r.data.smsMarketingConsent).toBe("granted");
      expect(r.data.customFields).toEqual({ size: "M" });
    }
  });

  it("reports invalid rows instead of importing them", () => {
    const r = mapRow({ Name: "", Email: "not-an-email" }, { Name: "fullName", Email: "email" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
  });

  it("rejects impossible birthdays", () => {
    const r = mapRow({ Name: "A", Phone: "0244123456", DOB: "31/02" }, { Name: "fullName", Phone: "phone", DOB: "birthday_dmy" });
    expect(r.ok).toBe(false);
  });

  it("treats unknown consent values as unknown, never as granted", () => {
    const r = mapRow({ Name: "A", Phone: "0244123456", C: "maybe" }, { Name: "fullName", Phone: "phone", C: "smsMarketingConsent" });
    expect(r.ok && r.data.smsMarketingConsent).toBe("unknown");
  });
});
