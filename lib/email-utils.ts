export function normalizeEmail(email: string): string {
  const value = email.trim().toLowerCase();
  const [local, domain] = value.split("@");
  if (!local || !domain) return value;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.split("+")[0].replaceAll(".", "")}@gmail.com`;
  }
  return value;
}
