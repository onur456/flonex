import { BrandMark } from "@/components/landing/BrandMark";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[#0A0C0E] text-slate-100 flex items-center justify-center p-6">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-green-400/10 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <BrandMark subtitle="AI CMO Engine" titleAs="h1" />
        </div>

        <div className="bg-[#121619] border border-white/10 rounded-2xl p-8 shadow-[0_0_25px_rgba(16,185,129,0.2)] backdrop-blur-sm">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
            <p className="text-sm text-zinc-400 mt-1">{subtitle}</p>
          </div>

          {children}

          <div className="mt-6 text-center text-sm text-slate-400">{footer}</div>
        </div>
      </div>
    </div>
  );
}
