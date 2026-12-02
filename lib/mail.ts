import nodemailer from "nodemailer";

type GuardianMail = {
  to: string;
  guardianName: string;
  studentName: string;
  consentUrl: string;
};

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

export async function sendGuardianConsentEmail(input: GuardianMail): Promise<void> {
  const subject = "Sınıf Arkadaşım — veli onayı";
  const text = `Merhaba ${input.guardianName},\n\n${input.studentName} adlı öğrencinin Sınıf Arkadaşım hesabı için veli onayı gerekiyor.\n\nKVKK metnini okuyup onaylamak için: ${input.consentUrl}\n\nBağlantı 7 gün geçerlidir ve tek kullanımlıktır.`;
  if (!smtpConfigured()) {
    console.info("[guardian-consent-email]", { to: input.to, consentUrl: input.consentUrl, subject });
    return;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER && process.env.SMTP_PASS
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: input.to,
    subject,
    text,
  });
}

export async function sendActionEmail(input: { to: string; subject: string; text: string }): Promise<void> {
  if (!smtpConfigured()) {
    console.info("[account-action-email]", { to: input.to, subject: input.subject, text: input.text });
    return;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER && process.env.SMTP_PASS ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transporter.sendMail({ from: process.env.SMTP_FROM, to: input.to, subject: input.subject, text: input.text });
}
