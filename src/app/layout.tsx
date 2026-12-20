import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Navigation } from './navigation';
import { ToastProvider } from './toasts';
import './globals.css';

const inter = Inter({
    subsets: ['latin', 'latin-ext'],
    display: 'swap',
    variable: '--font-inter',
});

export const metadata: Metadata = {
    title: 'Discfolio',
    description: 'Keep track of your physical music collection.',
};

export default function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang='en' className={inter.variable}>
            <body className='min-h-screen bg-background font-sans text-foreground'>
                <a className='skip-link' href='#main-content'>
                    Skip to content
                </a>
                <ToastProvider>
                    <div className='app-shell'>
                        <Navigation />
                        <main id='main-content' className='main-content'>
                            {children}
                            <footer className='mt-8 border-t border-border pt-4 text-sm text-muted-foreground'>
                                This application uses Discogs’ API but is not
                                affiliated with, sponsored or endorsed by
                                Discogs. ‘Discogs’ is a trademark of Zink Media,
                                LLC.
                            </footer>
                        </main>
                    </div>
                </ToastProvider>
            </body>
        </html>
    );
}
