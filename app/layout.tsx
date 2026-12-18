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

function resolveMetadataBase(): URL | undefined {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  if (!raw) return undefined;
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

const SITE_TITLE = 'Giftie XO Closet — The Purple Pearl';
const SITE_DESCRIPTION =
  'An interactive cinematic storytelling experience dedicated to Giftie XO — The Purple Pearl. Creative direction and development by Joel Amosu (JAM).';
const CREATOR_LOGO_URL = 'https://coachjam.vercel.app/logo.png';
const PREVIEW_IMAGE_URL = '/images/preview.jpg';

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: 'Giftie XO Closet',
  authors: [{ name: 'Joel Amosu (JAM)', url: 'https://coachjam.vercel.app' }],
  creator: 'Joel Amosu (JAM)',
  publisher: 'JAM',
  icons: {
    icon: [{ url: CREATOR_LOGO_URL, type: 'image/png' }],
    shortcut: [{ url: CREATOR_LOGO_URL, type: 'image/png' }],
    apple: [{ url: CREATOR_LOGO_URL, type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Giftie XO Closet',
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: 'Giftie XO Closet',
    type: 'website',
    images: [
      {
        url: PREVIEW_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: 'Giftie XO Closet — The Purple Pearl',
      },
      {
        url: CREATOR_LOGO_URL,
        alt: 'JAM — Joel Amosu Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [PREVIEW_IMAGE_URL],
  },
  other: {
    'og:logo': CREATOR_LOGO_URL,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FDFBFF' },
    { media: '(prefers-color-scheme: dark)', color: '#190D2B' },
  ],
};

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'CreativeWork',
  name: SITE_TITLE,
  alternateName: 'The Purple Pearl',
  description: SITE_DESCRIPTION,
  image: PREVIEW_IMAGE_URL,
  creator: {
    '@type': 'Person',
    name: 'Joel Amosu',
    alternateName: 'JAM',
    url: 'https://coachjam.vercel.app',
    image: CREATOR_LOGO_URL,
  },
  publisher: {
    '@type': 'Organization',
    name: 'JAM',
    url: 'https://coachjam.vercel.app',
    logo: {
      '@type': 'ImageObject',
      url: CREATOR_LOGO_URL,
    },
  },
  about: 'Giftie XO — The Purple Pearl',
  inLanguage: 'en',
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        {children}
      </body>
    </html>
  );
}
