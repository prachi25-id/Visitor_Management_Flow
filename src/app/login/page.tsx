'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Lock, User, ArrowRight, ShieldCheck, QrCode, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (response.ok) {
        toast.success('Signed in successfully');
        if (data.mustChangePassword) {
          router.push('/change-password?force=true');
          return;
        }

        router.push('/admin');
      } else {
        toast.error(data.error || 'Invalid username or password');
      }
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-1 overflow-hidden">
        {/* Left Enterprise Panel */}
        <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-12 bg-slate-900 text-white overflow-hidden">
          <div
            className="absolute inset-0 opacity-15"
            style={{
              backgroundImage: 'radial-gradient(circle, #94a3b8 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="relative z-10">
            <IdentiqaBrand variant="light" />
          </div>

          <div className="relative z-10 space-y-6 max-w-lg">
            <h1 className="text-4xl font-bold tracking-tight leading-tight">
              Secure, Auditable Office Visitor Access Control
            </h1>
            <p className="text-slate-300 text-base leading-relaxed">
              Manage OTP-verified visitor registrations, front-desk receptionist approvals,
              cryptographic QR passes, and security gate check-in/out across Identiqa Technologies.
            </p>
            <div className="grid grid-cols-1 gap-3 pt-4">
              {[
                { icon: Smartphone, title: 'Twilio Verify SMS OTP', desc: 'Mandatory mobile verification before visitor submission' },
                { icon: ShieldCheck, title: 'Administrator Approval Gate', desc: 'Zero auto-issued QR passes without authorized review' },
                { icon: QrCode, title: 'Offline-Ready Visitor Passes', desc: 'Branded QR visitor passes with full visit details' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <item.icon className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="text-xs text-slate-300">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 text-xs text-slate-400">
            © {new Date().getFullYear()} Identiqa Technologies · Enterprise Security Operations
          </div>
        </div>

        {/* Right Sign-in Panel */}
        <div className="flex flex-1 flex-col justify-center items-center p-6 sm:p-10">
          <div className="w-full max-w-md space-y-6">
            <div className="lg:hidden flex justify-center">
              <IdentiqaBrand />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Admin Sign In</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Access the Identiqa Visitor Management System Administrator Console
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="username">Admin Username</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      id="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. admin"
                      className="pl-9 h-10"
                      required
                      disabled={isLoading}
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="pl-9 h-10"
                      required
                      disabled={isLoading}
                      autoComplete="current-password"
                    />
                  </div>
                </div>

                <Button type="submit" disabled={isLoading} className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white">
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>Visiting Identiqa Technologies?</span>
                <Link href="/public/appointment" className="font-semibold text-indigo-600 hover:text-indigo-700">
                  Visitor Self-Registration →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <IdentiqaFooter className="lg:hidden" />
    </div>
  );
}
