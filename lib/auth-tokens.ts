import { prisma } from "@/lib/db";
import { createToken, hashToken } from "@/lib/tokens";
import { sendActionEmail } from "@/lib/mail";

export type ActionTokenKind = "SET_PASSWORD" | "PASSWORD_RESET";

export async function createActionToken(userId: string, type: ActionTokenKind, hours: number) {
  const token = createToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  await prisma.actionToken.create({
    data: { userId, type, tokenHash, expiresAt },
  });
  return { token, expiresAt };
}

export async function sendSetPasswordEmail(input: {
  userId: string;
  email: string;
  name: string | null;
  type: ActionTokenKind;
  hours: number;
}) {
  const { token } = await createActionToken(input.userId, input.type, input.hours);
  const base = (process.env.AUTH_URL || "https://ders.zk.net.tr").replace(/\/$/, "");
  const url = `${base}/sifre-belirle/${encodeURIComponent(token)}`;
  await sendActionEmail({
    to: input.email,
    subject: input.type === "SET_PASSWORD" ? "Sınıf Arkadaşım — şifreni belirle" : "Sınıf Arkadaşım — şifre sıfırlama",
    text: `Merhaba ${input.name || ""},\n\nHesabın için şifre belirlemek üzere bu bağlantıyı kullan: ${url}\n\nBağlantı ${input.hours} saat geçerlidir ve tek kullanımlıktır.`,
    name: input.name || "",
    actionUrl: url,
    actionLabel: input.type === "SET_PASSWORD" ? "Şifremi belirle" : "Şifremi sıfırla",
    message: input.type === "SET_PASSWORD" ? "Hesabın için güvenli bir şifre belirle." : "Hesabın için yeni bir şifre belirle.",
    expiry: `Bağlantı ${input.hours} saat`,
  });
}
