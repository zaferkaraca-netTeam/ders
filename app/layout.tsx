import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sınıf Arkadaşım",
  description: "MEB kazanımlarına göre çalışan, seviyene uygun yapay zekâ sınıf arkadaşın.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
        <body>
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-H3G3JP8DZ1"></script>
        <script dangerouslySetInnerHTML={{ __html: `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', 'G-H3G3JP8DZ1');` }} />
        {children}
      </body>
    </html>
  );
}
