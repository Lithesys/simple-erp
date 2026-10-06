import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lan Duy Linh · Bán hàng',
  description: 'Phần mềm bán hàng và quản lý hàng hóa Lan Duy Linh',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
