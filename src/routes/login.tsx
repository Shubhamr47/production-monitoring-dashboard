import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, Factory, LockKeyhole, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProductionData } from "@/context/production-data-context";
import dolphinLogo from "@/images/logo.png";
import { DEMO_ACCOUNTS, ROLE_ACCESS } from "@/lib/demo-access";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { login } = useProductionData();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!username.trim()) {
      setError("Enter a username.");
      return;
    }
    if (!password) {
      setError("Enter a password.");
      return;
    }
    const message = login(username, password);
    if (message) {
      setError(message);
      return;
    }
    navigate({ to: "/" });
  };

  return (
    <main className="grid min-h-screen bg-[#f7f8fa] lg:grid-cols-[1.04fr_0.96fr]">
      <section className="relative isolate flex min-h-[320px] flex-col justify-between overflow-hidden bg-[#101a2a] px-7 py-7 text-white sm:min-h-[400px] sm:px-12 sm:py-10 lg:min-h-screen lg:px-[clamp(3rem,7vw,7.5rem)] lg:py-12">
        <div className="absolute inset-0 -z-10 opacity-90" aria-hidden="true">
          <svg className="h-full w-full" viewBox="0 0 900 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
            <defs>
              <linearGradient id="panelShade" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#15263a"/><stop offset=".58" stopColor="#111c2b"/><stop offset="1" stopColor="#0b1421"/></linearGradient>
              <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8294a7"/><stop offset=".45" stopColor="#34485e"/><stop offset="1" stopColor="#1d2e41"/></linearGradient>
              <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0v48" fill="none" stroke="#9bb2ca" strokeOpacity=".09" strokeWidth="1"/></pattern>
              <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#0e1928" stopOpacity=".06"/><stop offset="1" stopColor="#0e1928" stopOpacity=".68"/></linearGradient>
            </defs>
            <rect width="900" height="1000" fill="url(#panelShade)"/><rect width="900" height="1000" fill="url(#grid)"/>
            <g transform="translate(80 125)" opacity=".95" stroke="#a3b7cc" strokeOpacity=".5" strokeWidth="2">
              <path d="M95 84h510v44H95z" fill="#23364a"/><path d="M130 128h48v460h-48zM522 128h48v460h-48z" fill="url(#steel)"/>
              <path d="M164 177h370v228H164z" fill="#1c2c3e"/><path d="M205 205h286v170H205z" fill="url(#steel)"/>
              <path d="M286 141h124v48H286zM311 190h74v86h-74z" fill="#52677d"/><path d="M276 277h146v98H276z" fill="#26394d"/>
              <path d="M112 593h476v45H112zM78 638h540v31H78z" fill="#293d52"/>
              <path d="M188 405h302v110H188z" fill="#24374b"/><path d="M225 434h228v44H225z" fill="#60778d"/>
              <path d="M160 515h354v35H160z" fill="#3d5268"/><path d="M86 669h518v24H86z" fill="#15283b"/>
              <g fill="#9eb4c9" stroke="none" opacity=".8"><circle cx="152" cy="107" r="5"/><circle cx="548" cy="107" r="5"/><circle cx="151" cy="614" r="5"/><circle cx="546" cy="614" r="5"/></g>
              <path d="M604 171h76v398h-76zM610 185h64M610 224h64M610 263h64M610 302h64M610 341h64M610 380h64M610 419h64M610 458h64M610 497h64" fill="none" stroke="#5e7892"/>
              <path d="M160 704h420l-38 110H198z" fill="#17283a"/><path d="M220 814h78v75h-78zM450 814h78v75h-78z" fill="#293d52"/>
              <path d="M326 699v-58" stroke="#6fa6d6" strokeWidth="4"/>
            </g>
            <rect width="900" height="1000" fill="url(#fade)"/>
            <path d="M700 130h115v1H700zM757 72v116h1V72z" stroke="#7eb5e5" strokeOpacity=".25"/>
          </svg>
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0b1422]/20 via-transparent to-[#0b1422]/80" aria-hidden="true" />

        <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-lg border border-white/15 bg-white/[0.06] text-[#a9c9e8]">
              <Factory className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <span className="text-[13px] font-semibold tracking-[0.14em] text-white/90">DOLPHIN DIECAST</span>
          </div>
        </div>

        <div className="my-14 max-w-xl animate-in fade-in slide-in-from-bottom-3 duration-700 lg:my-0">
          <div className="mb-5 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#a8c9e8]">
            <span className="size-1.5 rounded-full bg-[#75b6ef]" /> Plant intelligence platform
          </div>
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.045em] sm:text-5xl lg:text-[clamp(3rem,5vw,4.8rem)]">Dolphin<br className="hidden sm:block" /> Diecast</h1>
          <p className="mt-5 max-w-md text-base leading-7 text-slate-300 sm:text-lg">Intelligent Production Monitoring</p>
          <div className="mt-9 hidden items-center gap-3 text-xs text-slate-400 sm:flex">
            <span className="h-px w-9 bg-[#6aa7dc]" /> Clear visibility across every shift, machine, and part.
          </div>
        </div>

        <div className="hidden items-center justify-between border-t border-white/10 pt-5 text-[11px] text-slate-400 lg:flex">
          <span>HPDC MONITOR</span><span>BUILT FOR THE FACTORY FLOOR</span>
        </div>
      </section>

      <section className="flex min-h-[560px] items-center justify-center px-6 py-12 sm:px-10 lg:min-h-screen lg:px-12 xl:px-20">
        <div className="w-full max-w-[420px] animate-in fade-in slide-in-from-bottom-2 duration-700">
          <img src={dolphinLogo} alt="Dolphin Die Cast — Engineering Intelligent Casting Solutions" className="mb-7 block h-auto w-full object-contain object-left" />
          <div className="mb-9 flex items-center gap-2 text-xs font-medium text-[#516176]">
            <LockKeyhole className="size-4 text-[#5c83aa]" aria-hidden="true" /> Demo workspace access
          </div>
          <header className="mb-8">
            <h2 className="text-[30px] font-semibold tracking-[-0.035em] text-[#172235]">Welcome back</h2>
            <p className="mt-2 text-sm leading-6 text-[#677487]">Sign in to continue to your production workspace.</p>
          </header>

          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="username" className="text-[13px] font-medium text-[#344256]">Username</Label>
              <Input id="username" name="username" autoComplete="username" autoFocus value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} placeholder="Enter your username" className="h-12 rounded-lg border-[#dce2e9] bg-white px-3.5 text-sm shadow-none placeholder:text-[#9aa5b3] focus-visible:border-[#6b9dcc] focus-visible:ring-4 focus-visible:ring-[#5b9bd5]/15" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-[13px] font-medium text-[#344256]">Password</Label>
              <div className="relative">
                <Input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} placeholder="Enter your password" className="h-12 rounded-lg border-[#dce2e9] bg-white px-3.5 pr-11 text-sm shadow-none placeholder:text-[#9aa5b3] focus-visible:border-[#6b9dcc] focus-visible:ring-4 focus-visible:ring-[#5b9bd5]/15" />
                <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-[#8290a1] transition-colors hover:text-[#243d5a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6b9dcc]" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff className="size-[17px]" /> : <Eye className="size-[17px]" />}
                </button>
              </div>
            </div>

            {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

            <Button type="submit" className="group mt-2 h-12 w-full rounded-lg bg-[#172a42] text-sm font-medium text-white shadow-[0_5px_12px_-5px_rgba(23,42,66,0.45)] transition-all hover:bg-[#213d5d] hover:shadow-[0_8px_18px_-6px_rgba(23,42,66,0.5)]">
              Sign in <ArrowRight className="ml-1 size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Button>
          </form>

          <div className="mt-7 border-t border-[#e5e9ee] pt-5">
            <div className="flex items-start gap-2.5 text-xs leading-5 text-[#7a8796]">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#8a9caf]" aria-hidden="true" />
              <p>Demo access is stored in this browser only. No server authentication is used.</p>
            </div>
            <details className="group mt-4 rounded-md text-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between rounded-md py-2 text-xs font-medium text-[#637286] transition-colors hover:text-[#1d3856] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b9dcc] [&::-webkit-details-marker]:hidden">
                <span>Demo account credentials</span><span className="text-[11px] text-[#98a4b2] group-open:hidden">Show</span><span className="hidden text-[11px] text-[#98a4b2] group-open:inline">Hide</span>
              </summary>
              <div className="mt-2 overflow-hidden rounded-lg border border-[#e1e6ec] bg-white">
                {DEMO_ACCOUNTS.map((account, index) => (
                  <div key={account.username} className={`grid grid-cols-[1fr_auto] items-center gap-3 px-3.5 py-3 text-xs ${index ? "border-t border-[#edf0f3]" : ""}`}>
                    <span className="font-medium text-[#344256]">{ROLE_ACCESS[account.role].label}</span>
                    <span className="font-mono text-[11px] text-[#778597]">{account.username} / {account.password}</span>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </div>
      </section>
    </main>
  );
}
