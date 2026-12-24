import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { WindowManagerProvider } from "../context/WindowManager";
import { ThemeProvider } from "../context/ThemeContext";
import AppPreloader from "../components/AppPreloader";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Midnight OS",
  description: "A desktop in the browser with a terminal, shared files and an emulated x86 PC that boots KolibriOS.",
  icons: {
    icon: [
      { url: "/midnight-os/favicon.ico", sizes: "48x48" },
      { url: "/midnight-os/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/midnight-os/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <AppPreloader />
        <a href="#desktop-stage" className="skip-link">Skip to desktop</a>
        <ThemeProvider>
          <WindowManagerProvider>
            {children}
          </WindowManagerProvider>
        </ThemeProvider>
        {/* The animated signature tab icon (public/sig-favicon.js, built in portfolio-v1/brand/favicon). */}
        <Script src="/midnight-os/sig-favicon.js?v=28de3e4442" strategy="afterInteractive" data-sig-motif="boot" data-sig-accent="#94A3B8" />
      </body>
    </html>
  );
}
