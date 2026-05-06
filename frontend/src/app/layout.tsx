import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Order Supervisor — AI-Powered Order Intelligence",
  description:
    "Long-running AI agent that monitors, reasons, and acts on your orders throughout their entire lifecycle.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Navbar />
        <main className="relative z-10 pb-12" style={{ paddingTop: "80px" }}>{children}</main>
      </body>
    </html>
  );
}
