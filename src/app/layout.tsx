import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import {
    isSidebarCollapsed,
    sidebarCookie,
} from '@/components/organisms/sidebar-cookie';
import { interVariables } from './fonts/inter';
import { Navigation } from './navigation';
import { ToastProvider } from './toasts';
import './globals.css';

export const metadata: Metadata = {
    title: 'Discfolio',
    description: 'Keep track of your physical music collection.',
};

// The page fills the display, and the safe-area insets have values.
export const viewport: Viewport = { viewportFit: 'cover' };

export default async function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const sidebar = (await cookies()).get(sidebarCookie)?.value;
    return (
        <html lang='en' className={interVariables}>
            <body className='min-h-screen bg-background font-sans text-foreground'>
                <a className='skip-link' href='#main-content'>
                    Skip to content
                </a>
                <ToastProvider>
                    <div className='app-shell'>
                        <Navigation
                            sidebarCollapsed={isSidebarCollapsed(sidebar)}
                        />
                        <main id='main-content' className='main-content'>
                            {children}
                        </main>
                    </div>
                </ToastProvider>
            </body>
        </html>
    );
}
