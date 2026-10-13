import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import "daterangepicker/daterangepicker.css";
import "react-loading-skeleton/dist/skeleton.css";
import { ToastContainer } from "react-toastify";
import { AppProviders } from "@/components/app-providers";

const roboto = Roboto({
  subsets: ["latin", "vietnamese"],
  variable: "--font-roboto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lan Duy Linh",
  description: "Phần mềm bán hàng và quản lý hàng hóa Lan Duy Linh",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={roboto.variable}>
      <body>
        <AppProviders>
          {children}
          <ToastContainer position="top-right" autoClose={3200} newestOnTop />
        </AppProviders>
      </body>
    </html>
  );
}
