import type { Metadata } from "next";
import { IBM_Plex_Mono, Manrope } from "next/font/google";
import "./globals.css";
import { OdysseyProvider } from "@/lib/odyssey-store";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "odyssée — L'école des quêtes",
  description:
    "It's the quest, not the result. Une école où les agents IA exécutent et les humains questionnent, débattent et décident ensemble.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${manrope.variable} ${ibmPlexMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#011412] text-[#ecf7f1] font-sans selection:bg-[#b0edc4]/30 selection:text-[#ecf7f1] overflow-x-hidden">
        <OdysseyProvider>{children}</OdysseyProvider>
      </body>
    </html>
  );
}
