import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Providers } from "@/components/Providers";
import { PLATFORM } from "@/lib/pricing";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-display",
  subsets: ["latin"],
});

const siteTitle = `${PLATFORM.name} | Eat local. Pay less. Try something new.`;
const ogImage = {
  url: "https://gorditopass.com/og.png",
  width: 1200,
  height: 630,
  alt: PLATFORM.name,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://gorditopass.com"),
  title: {
    default: `${PLATFORM.name} — Local food member deals`,
    template: `%s · ${PLATFORM.name}`,
  },
  description: PLATFORM.mission,
  openGraph: {
    title: siteTitle,
    description: PLATFORM.tagline,
    url: "https://gorditopass.com",
    type: "website",
    images: [ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: PLATFORM.tagline,
    images: [ogImage],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${outfit.variable} h-full`}>
      <body className="gp-gradient flex min-h-full flex-col antialiased">
        <Providers>
          <a href="#main" className="gp-skip">
            Skip to content
          </a>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
