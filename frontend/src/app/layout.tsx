import type { Metadata } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.plantingarden.com"
  ),
  title: "Plants in Garden",
  description: "Fresh plants, seeds & garden supplies",
  openGraph: {
    title: "Plants in Garden",
    description: "Fresh plants, seeds & garden supplies",
    siteName: "Plants in Garden",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Plants in Garden",
    description: "Fresh plants, seeds & garden supplies",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${montserrat.variable} ${playfairDisplay.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-montserrat">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
