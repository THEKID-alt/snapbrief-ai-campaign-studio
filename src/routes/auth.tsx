import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { parseRecoveryError } from "@/lib/auth-recovery";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in to SnapBrief — AI marketing campaign generator" },
      {
        name: "description",
        content:
          "Sign in or create a free SnapBrief account to turn one product into a complete marketing campaign.",
      },
      { property: "og:title", content: "Sign in to SnapBrief" },
      {
        property: "og:description",
        content: "Access your SnapBrief campaigns and generate new ones.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

const MIN_PASSWORD_LENGTH = 8;

const credentialsSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`),
});

type Mode = "signin" | "signup" | "forgot" | "update";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password-recovery links return here with a temporary session.
  useEffect(() => {
    let active = true;
    let sawRecovery = false;

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        sawRecovery = true;
        setError(null);
        setMode("update");
      }
    });

    const recoveryError = parseRecoveryError(window.location.href);
    if (recoveryError) {
      setError(recoveryError);
      setMode("forgot");
    } else if (new URL(window.location.href).searchParams.get("mode") === "update") {
      supabase.auth.getSession().then(({ data: sessionData }) => {
        if (!active || sawRecovery) return;
        if (sessionData.session) {
          setMode("update");
        } else {
          setError("Your password reset link has expired or is missing a session. Request a new one below.");
          setMode("forgot");
        }
      });
    }

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === "forgot") {
      const parsed = z.string().email().safeParse(email);
      if (!parsed.success) return setError("Enter a valid email address");
      setBusy(true);
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth?mode=update`,
      });
      setBusy(false);
      if (resetError) return setError(resetError.message);
      toast.success("Password reset email sent", { description: "Check your inbox for the link." });
      setMode("signin");
      return;
    }

    if (mode === "update") {
      if (password.length < MIN_PASSWORD_LENGTH) {
        return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
      }
      setBusy(true);
      const { error: updateError } = await supabase.auth.updateUser({ password });
      setBusy(false);
      if (updateError) return setError(updateError.message);
      toast.success("Password updated");
      await navigate({ to: "/dashboard" });
      return;
    }

    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check your details");

    setBusy(true);
    if (mode === "signup") {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth`,
          data: { full_name: fullName },
        },
      });
      setBusy(false);
      if (signUpError) return setError(signUpError.message);
      if (!signUpData.session) {
        toast.success("Check your email", {
          description: "Confirm your email address before signing in.",
        });
        setMode("signin");
        setPassword("");
        return;
      }
      toast.success("Account created", { description: "Welcome to SnapBrief." });
      await navigate({ to: "/dashboard" });
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (signInError) return setError(signInError.message);
    await navigate({ to: "/dashboard" });
  };

  const signInWithGoogle = async () => {
    setError(null);
    setBusy(true);
    let result: { error?: unknown; redirected?: boolean };
    try {
      result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/auth`,
      });
    } catch {
      setBusy(false);
      setError("Google sign-in could not connect. Please try again.");
      return;
    }
    if (result.error) {
      setBusy(false);
      setError(typeof result.error === "string" ? result.error : "Google sign-in failed");
      return;
    }
    if (result.redirected) return;
    setBusy(false);
    await navigate({ to: "/dashboard" });
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-6 sm:px-6">
        <Link to="/">
          <Logo />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft className="size-4" /> Back to site
          </Link>
        </Button>
      </header>

      <div className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:items-center">
        <div className="w-full max-w-md animate-rise">
          <div className="card-surface p-6 sm:p-8">
            {mode === "update" ? (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-semibold">Set a new password</h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Choose a new password for your SnapBrief account.
                  </p>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-password">New password</Label>
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Use at least {MIN_PASSWORD_LENGTH} characters.
                    </p>
                  </div>
                  {error && <p className="text-sm font-medium text-destructive">{error}</p>}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />} Update password
                  </Button>
                </form>
              </div>
            ) : mode === "forgot" ? (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-semibold">Reset your password</h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    We'll email you a secure link to set a new password.
                  </p>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reset-email">Email</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  {error && <p className="text-sm font-medium text-destructive">{error}</p>}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />} Send reset link
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setMode("signin")}
                  >
                    Back to sign in
                  </Button>
                </form>
              </div>
            ) : (
              <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)}>
                <div className="mb-6">
                  <h1 className="text-2xl font-semibold">
                    {mode === "signup" ? "Create your account" : "Welcome back"}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {mode === "signup"
                      ? "Start turning products into full campaigns."
                      : "Sign in to your SnapBrief workspace."}
                  </p>
                </div>

                <TabsList className="mb-6 grid w-full grid-cols-2">
                  <TabsTrigger value="signin">Sign in</TabsTrigger>
                  <TabsTrigger value="signup">Sign up</TabsTrigger>
                </TabsList>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <TabsContent value="signup" className="mt-0 space-y-2">
                    <Label htmlFor="full-name">Full name</Label>
                    <Input
                      id="full-name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                    />
                  </TabsContent>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={() => setMode("forgot")}
                          className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      required
                      minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    {mode === "signup" && (
                      <p className="text-xs text-muted-foreground">
                        Use at least {MIN_PASSWORD_LENGTH} characters.
                      </p>
                    )}
                  </div>

                  {error && (
                    <p role="alert" className="text-sm font-medium text-destructive">
                      {error}
                    </p>
                  )}

                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    {mode === "signup" ? "Create account" : "Sign in"}
                  </Button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or
                  <span className="h-px flex-1 bg-border" />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={signInWithGoogle}
                  disabled={busy}
                >
                  <GoogleIcon /> Continue with Google
                </Button>
              </Tabs>
            )}
          </div>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            Your campaigns are private to your account.
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.29-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
