import type { Metadata } from "next";
import NoticeHost from "./components/shared/Notices";
import { Geist, Geist_Mono, Playfair_Display, Special_Elite } from "next/font/google";
import "./globals.css";
import 'mapbox-gl/dist/mapbox-gl.css';
import IconProvider from "./components/shared/IconProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// MOVED THIS UP: It must be defined before RootLayout uses it!
const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

// Typewriter lettering for the journal
const specialElite = Special_Elite({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-journal",
});

export const metadata: Metadata = {
  title: "Travel Planner", // Feel free to change your app name here!
  description: "A beautiful travel itinerary planner",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} ${specialElite.variable} antialiased font-sans text-gray-900`}>
        <IconProvider>{children}<NoticeHost /></IconProvider>
      </body>
    </html>
  );
}