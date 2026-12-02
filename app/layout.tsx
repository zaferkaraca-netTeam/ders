import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sınıf Arkadaşım",
  description: "MEB kazanımlarına göre çalışan, seviyene uygun yapay zekâ sınıf arkadaşın.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
