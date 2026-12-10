import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Battery Passport",
  description: "Create and check EU battery passports before 18 February 2027.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">
        {children}
      </body>
    </html>
  );
}
