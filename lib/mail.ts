import nodemailer from "nodemailer";

type GuardianMail = { to: string; guardianName: string; studentName: string; consentUrl: string };
type ActionMail = { to: string; subject: string; text: string; name?: string; actionUrl?: string; actionLabel?: string; message?: string; expiry?: string };

const BREVO_SENDER = { name: "Sınıf Arkadaşım", email: "cevap@zk.net.tr" };

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function brevoConfigured(templateId?: string): boolean {
  return Boolean(process.env.BREVO_API_KEY && templateId);
}

async function sendBrevo(templateId: string, to: string, params: Record<string, string>) {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY || "", "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: BREVO_SENDER, to: [{ email: to }], templateId: Number(templateId), params }),
  });
  if (!response.ok) throw new Error(`BREVO_SEND_${response.status}`);
}

export async function sendGuardianConsentEmail(input: GuardianMail): Promise<void> {
  if (brevoConfigured(process.env.BREVO_TEMPLATE_GUARDIAN_ID)) {
    await sendBrevo(process.env.BREVO_TEMPLATE_GUARDIAN_ID!, input.to, {
      guardianName: input.guardianName,
      studentName: input.studentName,
      consentUrl: input.consentUrl,
    });
    return;
  }
  const subject = "Sınıf Arkadaşım — veli onayı";
  const text = `Merhaba ${input.guardianName},\n\n${input.studentName} adlı öğrencinin Sınıf Arkadaşım hesabı için veli onayı gerekiyor.\n\nKVKK metnini okuyup onaylamak için: ${input.consentUrl}\n\nBağlantı 7 gün geçerlidir ve tek kullanımlıktır.`;
  if (!smtpConfigured()) {
    console.info("[guardian-consent-email]", { to: input.to, consentUrl: input.consentUrl, subject });
    return;
  }
  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465, auth: process.env.SMTP_USER && process.env.SMTP_PASS ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await transporter.sendMail({ from: process.env.SMTP_FROM, to: input.to, subject, text });
}

export async function sendActionEmail(input: ActionMail): Promise<void> {
  if (brevoConfigured(process.env.BREVO_TEMPLATE_ACTION_ID) && input.actionUrl) {
    await sendBrevo(process.env.BREVO_TEMPLATE_ACTION_ID!, input.to, {
      name: input.name || "",
      message: input.message || input.subject,
      actionUrl: input.actionUrl,
      actionLabel: input.actionLabel || "Bağlantıyı aç",
      expiry: input.expiry || "Bağlantı 48 saat",
    });
    return;
  }
  if (!smtpConfigured()) {
    console.info("[account-action-email]", { to: input.to, subject: input.subject, text: input.text });
    return;
  }
  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465, auth: process.env.SMTP_USER && process.env.SMTP_PASS ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await transporter.sendMail({ from: process.env.SMTP_FROM, to: input.to, subject: input.subject, text: input.text });
}
