import type { Metadata, Viewport } from "next";
import {
  Amiri,
  Noto_Naskh_Arabic,
  Noto_Nastaliq_Urdu,
  Inter,
} from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import "./globals.css";

const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

const notoNaskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-naskh",
  display: "swap",
});

const notoNastaliq = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-nastaleeq",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "اصلاح و ارشاد",
  description:
    "اجتماعی طور پر درود شریف پڑھنے اور محفوظ آف لائن ہم آہنگی کا بااعتماد پلیٹ فارم۔",
  applicationName: "اصلاح و ارشاد",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "اصلاح و ارشاد",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f5132",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ur"
      dir="rtl"
      className={`${amiri.variable} ${notoNaskh.variable} ${notoNastaliq.variable} ${inter.variable}`}
    >
      <body className="font-urdu min-h-screen bg-white text-[#0f2419] antialiased selection:bg-[#e9f5ee] selection:text-[#0f5132]">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
