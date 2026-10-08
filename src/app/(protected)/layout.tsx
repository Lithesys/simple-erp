import { AppFrame } from "@/components/app-frame";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppFrame>{children}</AppFrame>;
}
