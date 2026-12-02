export function turnstileSiteKey(): string {
  return process.env.TURNSTILE_SITE_KEY || "";
}

export async function verifyTurnstile(token: FormDataEntryValue | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY || "";
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: String(token) });
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      cache: "no-store",
    });
    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

export function turnstileRequiredInProduction(): boolean {
  return process.env.NODE_ENV === "production" && !process.env.TURNSTILE_SITE_KEY;
}
