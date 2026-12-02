/**
 * Industry templates. One universal product; industries only seed
 * configurable custom fields, tags, retention thresholds and suggested
 * automations. Businesses can edit or remove everything a template creates.
 */

export type TemplateField = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "boolean" | "select" | "multi_select";
  options?: string[];
  isSensitive?: boolean;
};

export type IndustryTemplate = {
  code: string;
  label: string;
  fields: TemplateField[];
  tags: string[];
  /** Suggested inactivity thresholds (days). */
  atRiskAfterDays: number;
  inactiveAfterDays: number;
  /** Keys of automation templates (src/lib/automation/templates.ts) suggested for this industry. */
  suggestedAutomations: string[];
  /** Industries handling sensitive data get stricter defaults. */
  sensitive?: boolean;
};

const COMMON_AUTOMATIONS = ["birthday_greeting", "win_back_inactive", "post_purchase_thank_you"];

export const INDUSTRIES: IndustryTemplate[] = [
  {
    code: "retail",
    label: "Retail",
    fields: [
      { key: "preferred_categories", label: "Preferred categories", type: "multi_select", options: [] },
      { key: "product_preferences", label: "Product preferences", type: "text" },
      { key: "restock_interest", label: "Restock interest", type: "text" },
    ],
    tags: ["Walk-in", "Online", "Wholesale"],
    atRiskAfterDays: 45,
    inactiveAfterDays: 90,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
  {
    code: "fashion",
    label: "Fashion and clothing",
    fields: [
      { key: "preferred_categories", label: "Preferred categories", type: "multi_select", options: ["Men", "Women", "Kids", "Accessories"] },
      { key: "size", label: "Size", type: "text" },
      { key: "style_preferences", label: "Style preferences", type: "text" },
    ],
    tags: ["New arrivals interest", "Sale shopper"],
    atRiskAfterDays: 45,
    inactiveAfterDays: 90,
    suggestedAutomations: [...COMMON_AUTOMATIONS, "new_arrivals_interest"],
  },
  {
    code: "restaurant",
    label: "Restaurants and food services",
    fields: [
      { key: "favourite_meals", label: "Favourite meals", type: "text" },
      { key: "dietary_notes", label: "Dietary notes", type: "text" },
      { key: "preferred_branch", label: "Preferred branch", type: "text" },
    ],
    tags: ["Dine-in", "Delivery", "Events"],
    atRiskAfterDays: 21,
    inactiveAfterDays: 45,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
  {
    code: "beauty",
    label: "Beauty and salons",
    fields: [
      { key: "preferred_stylist", label: "Preferred stylist", type: "text" },
      { key: "treatment_history", label: "Treatment notes", type: "text" },
      { key: "recommended_return_days", label: "Recommended return (days)", type: "number" },
    ],
    tags: ["Hair", "Nails", "Skin"],
    atRiskAfterDays: 35,
    inactiveAfterDays: 70,
    suggestedAutomations: [...COMMON_AUTOMATIONS, "appointment_reminder", "return_visit_reminder"],
  },
  {
    code: "healthcare",
    label: "Healthcare and clinics",
    fields: [
      { key: "follow_up_required", label: "Follow-up required", type: "boolean" },
      { key: "communication_preference", label: "Communication preference", type: "select", options: ["SMS", "Phone call", "Email"] },
    ],
    tags: ["Follow-up", "Check-up due"],
    atRiskAfterDays: 120,
    inactiveAfterDays: 365,
    suggestedAutomations: ["appointment_reminder", "missed_appointment_follow_up"],
    sensitive: true,
  },
  {
    code: "hospitality",
    label: "Hospitality and hotels",
    fields: [
      { key: "room_preferences", label: "Room preferences", type: "text" },
      { key: "stay_purpose", label: "Typical stay purpose", type: "select", options: ["Business", "Leisure", "Event"] },
    ],
    tags: ["Corporate", "Returning guest"],
    atRiskAfterDays: 120,
    inactiveAfterDays: 240,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
  {
    code: "automotive",
    label: "Automotive",
    fields: [
      { key: "vehicle_make", label: "Vehicle make", type: "text" },
      { key: "vehicle_model", label: "Vehicle model", type: "text" },
      { key: "registration_number", label: "Registration number", type: "text" },
      { key: "next_service_date", label: "Next service date", type: "date" },
    ],
    tags: ["Fleet", "Private"],
    atRiskAfterDays: 120,
    inactiveAfterDays: 240,
    suggestedAutomations: ["service_due_reminder", "post_purchase_thank_you", "win_back_inactive"],
  },
  {
    code: "real_estate",
    label: "Real estate",
    fields: [
      { key: "property_interest", label: "Property interest", type: "select", options: ["Buy", "Rent", "Sell", "Invest"] },
      { key: "budget_range", label: "Budget range", type: "text" },
      { key: "preferred_locations", label: "Preferred locations", type: "text" },
      { key: "follow_up_status", label: "Follow-up status", type: "select", options: ["New enquiry", "Viewing booked", "Negotiating", "Closed"] },
    ],
    tags: ["Buyer", "Tenant", "Investor"],
    atRiskAfterDays: 30,
    inactiveAfterDays: 90,
    suggestedAutomations: ["enquiry_follow_up", "win_back_inactive"],
  },
  {
    code: "education",
    label: "Education",
    fields: [
      { key: "programme", label: "Programme / course", type: "text" },
      { key: "guardian_name", label: "Guardian name", type: "text" },
    ],
    tags: ["Student", "Parent", "Alumni"],
    atRiskAfterDays: 60,
    inactiveAfterDays: 180,
    suggestedAutomations: ["birthday_greeting"],
  },
  {
    code: "ecommerce",
    label: "E-commerce",
    fields: [
      { key: "preferred_categories", label: "Preferred categories", type: "multi_select", options: [] },
      { key: "delivery_area", label: "Delivery area", type: "text" },
    ],
    tags: ["First order", "Repeat buyer"],
    atRiskAfterDays: 45,
    inactiveAfterDays: 90,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
  {
    code: "professional_services",
    label: "Professional services",
    fields: [
      { key: "service_interest", label: "Service interest", type: "text" },
      { key: "company", label: "Company", type: "text" },
    ],
    tags: ["Retainer", "Project"],
    atRiskAfterDays: 60,
    inactiveAfterDays: 180,
    suggestedAutomations: ["enquiry_follow_up", "post_purchase_thank_you"],
  },
  {
    code: "financial_services",
    label: "Financial services",
    fields: [{ key: "product_interest", label: "Product interest", type: "text", isSensitive: true }],
    tags: ["Lead", "Client"],
    atRiskAfterDays: 90,
    inactiveAfterDays: 180,
    suggestedAutomations: ["enquiry_follow_up"],
    sensitive: true,
  },
  {
    code: "tourism",
    label: "Tourism",
    fields: [
      { key: "destination_interest", label: "Destination interest", type: "text" },
      { key: "travel_month", label: "Preferred travel month", type: "text" },
    ],
    tags: ["Group", "Solo", "Family"],
    atRiskAfterDays: 120,
    inactiveAfterDays: 365,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
  {
    code: "fitness",
    label: "Fitness and wellness",
    fields: [
      { key: "membership_type", label: "Membership type", type: "select", options: ["Monthly", "Quarterly", "Annual", "Pay-as-you-go"] },
      { key: "fitness_goals", label: "Fitness goals", type: "text" },
    ],
    tags: ["Member", "Trial"],
    atRiskAfterDays: 14,
    inactiveAfterDays: 30,
    suggestedAutomations: [...COMMON_AUTOMATIONS, "membership_anniversary"],
  },
  {
    code: "other",
    label: "Other",
    fields: [],
    tags: [],
    atRiskAfterDays: 45,
    inactiveAfterDays: 90,
    suggestedAutomations: COMMON_AUTOMATIONS,
  },
];

export const INDUSTRY_CODES = INDUSTRIES.map((i) => i.code);

export function industryTemplate(code: string): IndustryTemplate {
  return INDUSTRIES.find((i) => i.code === code) ?? INDUSTRIES[INDUSTRIES.length - 1];
}

export function industryLabel(code: string, custom?: string | null): string {
  if (code === "custom") return custom || "Custom";
  return industryTemplate(code).label;
}
