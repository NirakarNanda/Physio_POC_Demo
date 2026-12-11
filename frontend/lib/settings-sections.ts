export interface SettingsSection {
  value: string;
  label: string;
  hint: string;
  /** Roles that can see this section. Omitted = everyone. */
  roles?: ("owner" | "assistant")[];
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    value: "clinic",
    label: "Clinic profile",
    hint: "Your clinic's name, contact details and registration — shown on reports and receipts.",
    roles: ["owner"],
  },
  {
    value: "appointments",
    label: "Booking defaults",
    hint: "Your standard consultation fee, pre-filled on every booking.",
    roles: ["owner"],
  },
  {
    value: "team",
    label: "Team",
    hint: "Assistants who sign in to this clinic and feed data day to day.",
    roles: ["owner"],
  },
  {
    value: "appearance",
    label: "Appearance",
    hint: "Light, dark, or follow this device automatically.",
  },
  {
    value: "data",
    label: "Data export",
    hint: "Download patients and appointments as CSV files.",
  },
  {
    value: "security",
    label: "Security",
    hint: "Change your sign-in password.",
  },
];

export function settingsSectionHref(value: string) {
  return `/settings?section=${encodeURIComponent(value)}`;
}

/** Sections visible to a role (owner sees everything). */
export function visibleSections(role: "owner" | "assistant" | "doctor" | undefined): SettingsSection[] {
  if (!role) return SETTINGS_SECTIONS;
  return SETTINGS_SECTIONS.filter((s) => !s.roles || s.roles.includes(role as "owner" | "assistant"));
}
