import type { Metadata } from "next";
import { Inter, Noto_Sans_Thai } from "next/font/google";
import { APP_BRAND_NAME } from "@/types/domain";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: APP_BRAND_NAME,
    template: `%s · ${APP_BRAND_NAME}`,
  },
  description:
    "ระบบบริหารจัดการไอเดีย ข้อเสนอแนะ แจ้งบั๊ก และสนทนาแบบ Real-time สำหรับทีม Admin และ Developer",
  icons: {
    icon: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${inter.variable} ${notoSansThai.variable}`}>
      <body className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
