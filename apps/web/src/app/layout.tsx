import type { Metadata } from "next";
import { TopNav } from "@/components/top-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hearth and Trail — WoW: Forever Character Journey",
  description:
    "Interactive chronological character journey, Azeroth trail map, Time Machine paper-doll, and Hardcore Hall of the Fallen for World of Warcraft: Forever.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">
        <TopNav />
        {children}
      </body>
    </html>
  );
}
