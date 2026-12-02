import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { RegisterForm } from "@/components/auth/RegisterForm";

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user) redirect("/karsilama");

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-black">Sınıf arkadaşını bul</h2>
      <RegisterForm />
      <p className="text-xs muted">
        Veli e-postası verirsen hesabın veli onayına gönderilir. Onay tamamlanana kadar
        temel özellikler sınırlı olabilir.
      </p>
    </div>
  );
}
