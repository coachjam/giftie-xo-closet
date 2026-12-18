import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Playfair_Display } from 'next/font/google';
import './globals.css';

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant-garamond',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair-display',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Giftie XO Closet — The Purple Pearl',
  description:
    'An interactive cinematic storytelling experience dedicated to Giftie XO — The Purple Pearl. Creative direction and development by Joel Amosu (JAM).',
  openGraph: {
    title: 'Giftie XO Closet — The Purple Pearl',
    description:
      'An interactive cinematic storytelling experience dedicated to Giftie XO — The Purple Pearl. Creative direction and development by Joel Amosu (JAM).',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Giftie XO Closet — The Purple Pearl',
    description:
      'An interactive cinematic storytelling experience dedicated to Giftie XO — The Purple Pearl.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#FDFBFF',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cormorantGaramond.variable} ${playfairDisplay.variable} ${inter.variable}`}
    >
      <body
        suppressHydrationWarning
        className="h-dvh w-screen overflow-hidden bg-pearl-white font-inter text-night-violet antialiased"
      >
        {children}
      </body>
    </html>
  );
}
