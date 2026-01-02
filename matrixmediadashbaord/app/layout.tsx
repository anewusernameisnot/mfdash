import "./globals.css";

export const metadata = {
  title: "Matrix Team Dashboard",
  description: "FTC team workspace",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
