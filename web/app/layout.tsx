import type { Metadata, Viewport } from 'next';
import { defaultTheme, initializeTheme, themeColors } from '@/lib/theme';
import './globals.css';
import './sage.css';

const appName = 'Puzzle Pause';
const appDescription = 'Daily word and logic puzzles';
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://puzzlepause.app';

export const metadata: Metadata = {
    metadataBase: new URL(siteUrl),
    applicationName: appName,
    title: {
        default: appName,
        template: `%s | ${appName}`,
    },
    description: appDescription,
    manifest: '/manifest.webmanifest',
    icons: {
        icon: [
            {
                url: '/app_icon_dark.png',
                sizes: '1254x1254',
                type: 'image/png',
            },
        ],
        apple: [
            {
                url: '/app_icon_light.png',
                sizes: '1254x1254',
                type: 'image/png',
                media: '(prefers-color-scheme: light)',
            },
            {
                url: '/app_icon_dark.png',
                sizes: '1254x1254',
                type: 'image/png',
                media: '(prefers-color-scheme: dark)',
            },
        ],
    },
    appleWebApp: {
        capable: true,
        title: appName,
        statusBarStyle: 'black-translucent',
        startupImage: [
            {
                url: '/app_splash_light.png',
                media: '(prefers-color-scheme: light)',
            },
            {
                url: '/app_splash_dark.png',
                media: '(prefers-color-scheme: dark)',
            },
        ],
    },
    openGraph: {
        title: appName,
        description: appDescription,
        url: '/',
        siteName: appName,
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: appName,
        description: appDescription,
    },
};

export const viewport: Viewport = {
    themeColor: themeColors[defaultTheme],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" data-theme={defaultTheme} suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
            </head>
            <body suppressHydrationWarning>
                <div className="app-viewport">{children}</div>
            </body>
        </html>
    );
}
