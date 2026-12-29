import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { Zilla_Slab } from "next/font/google";
import { PriceCurrencyProvider } from "@/components/LifetimePrice";
import PostHogProvider from "@/components/PostHogProvider";
import VercelAnalytics from "@/components/VercelAnalytics";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { SITE_AUTHOR, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

// Títulos (h1-h3, vía --font-display en globals.css). Geist queda para el
// texto corrido.
const zillaSlab = Zilla_Slab({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-zilla-slab",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Blanco como el header de la app: en la PWA instalada la barra de estado
  // se funde con la UI en vez de mostrar una franja violeta.
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "control de horas para freelancers",
    "alternativa a Toggl Track gratis",
    "time tracking en español",
    "facturación para freelancers",
    "app para trackear horas de trabajo",
    "control de horas y facturación",
    "facturar horas a clientes",
    "registro de horas trabajadas por cliente",
    "time tracker gratis en español",
    "facturación freelance en pesos y dólares",
    "reporte de horas por cliente",
    "factura con detalle de horas",
    "Toggl Track en español",
    "control de horas consultores",
  ],
  applicationName: SITE_NAME,
  authors: [{ name: SITE_AUTHOR.name, url: SITE_AUTHOR.url }],
  creator: SITE_AUTHOR.name,
  publisher: SITE_NAME,
  category: "technology",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "es_AR",
    title: "Registruti — Trackeá tus horas, facturá a tus clientes. Gratis y en español.",
    description:
      "El time tracker pensado para freelancers de Latinoamérica: tarifas por cliente en 9 monedas, reportes claros y facturas en PDF con link público para que tu cliente vea cada hora. Empezá gratis hoy.",
  },
  twitter: {
    card: "summary_large_image",
    site: "@nicoproducto",
    creator: "@nicoproducto",
    title: "Registruti — Trackeá tus horas, facturá a tus clientes",
    description:
      "Control de horas y facturación para freelancers, gratis y en español. La alternativa a Toggl Track hecha en Latinoamérica.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  // Verificación de Google Search Console sin tocar código: setear la env var
  // NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION en Vercel con el token del método
  // "HTML tag" (solo el content, no la tag entera).
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${zillaSlab.variable}`}>
      <body>
        <PriceCurrencyProvider>{children}</PriceCurrencyProvider>
        <ServiceWorkerRegister />
        <VercelAnalytics />
        <PostHogProvider />
      </body>
    </html>
  );
}
