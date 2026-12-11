import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastContainer } from "react-toastify";
import { AppProviders } from "@/components/app-providers";

export const metadata: Metadata = {
  title: "ERP",
  description: "Phần mềm quản lý bán hàng ERP",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <AppProviders>
          {children}
          <ToastContainer position="top-right" autoClose={3200} newestOnTop />
        </AppProviders>
      </body>
    </html>
  );
}
