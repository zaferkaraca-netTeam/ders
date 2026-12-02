import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Adın en az 2 karakter olmalı.").max(60),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta yaz."),
  password: z.string().min(8, "Şifre en az 8 karakter olmalı.").max(100),
  guardianName: z.string().trim().min(2, "Veli adı en az 2 karakter olmalı.").max(80),
  guardianRelation: z.enum(["MOTHER", "FATHER", "OTHER"], {
    message: "Veli yakınlığını seç.",
  }),
  guardianEmail: z.string().trim().toLowerCase().email("Veli e-postası geçerli olmalı."),
  guardianPhone: z.string().trim().max(30).optional().or(z.literal("")),
  classCode: z.string().trim().max(16).optional().or(z.literal("")),
  kvkk: z.literal("on", { message: "KVKK aydınlatma metnini onaylamalısın." }),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta yaz."),
  password: z.string().min(1, "Şifreni yaz."),
});

export const onboardingSchema = z.object({
  levelId: z.string().trim().min(1, "Seviye seç."),
  subjectIds: z.array(z.string().min(1)).min(1, "En az bir ders seç."),
  agentName: z.string().trim().min(2, "Arkadaşının adı en az 2 karakter olmalı.").max(24),
  agentAvatar: z.string().trim().min(1).max(8),
  guardianName: z.string().trim().max(80).optional(),
  guardianRelation: z.enum(["MOTHER", "FATHER", "OTHER"]).optional(),
  guardianEmail: z.string().trim().toLowerCase().email("Veli e-postası geçerli olmalı.").optional().or(z.literal("")),
  guardianPhone: z.string().trim().max(30).optional().or(z.literal("")),
  kvkk: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
