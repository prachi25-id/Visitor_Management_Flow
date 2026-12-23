import type { Metadata } from 'next';
import './globals.css';
import { AppLayout } from '@/components/layout/app-layout';

export const metadata: Metadata = {
  title: {
    default: 'Identiqa Visitor Management System',
    template: '%s | Identiqa Visitor Management System',
  },
  description:
    'Enterprise Office Visitor Management System for Identiqa Technologies — OTP-verified registration, receptionist approval, secure QR visitor passes, and guard check-in/out.',
  keywords: [
    'Identiqa Technologies',
    'Visitor Management System',
    'QR Visitor Pass',
    'Enterprise Access Control',
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>
        <AppLayout>{children}</AppLayout>
      </body>
    </html>
  );
}
