import type { Metadata } from 'next';
import { Provider } from '@/components/provider';
import { mono, sans } from './fonts';
import './global.css';
import './docs.css';
import './home.css';

export const metadata: Metadata = {
  // Origin only: Open Graph URLs resolve against it. The base path is already in each URL.
  metadataBase: new URL(process.env.DOCS_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'expo-pico', template: '%s | expo-pico' },
  description:
    'Documentation for expo-pico: build an Expo app for PICO headsets with config plugins, Nitro Modules and Viro on OpenXR.',
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
