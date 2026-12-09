"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AVATAR_PRESETS, guestLoginSchema, registerSchema } from "@drawspace/shared";
import { Loader2, LogIn, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createClient, isSupabaseBrowserConfigured } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AuthPanelProps {
  initialMode?: "guest" | "signin" | "register";
  nextPath?: string;
}

export function AuthPanel({ initialMode = "guest", nextPath = "/dashboard" }: AuthPanelProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"guest" | "signin" | "register">(initialMode);
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_PRESETS[0].id);
  const [loading, setLoading] = useState(false);

  // Guest form
  const [guestUsername, setGuestUsername] = useState("");

  // Sign In form
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register form
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const avatarUri = `preset:${selectedAvatar}`;

  const ensureConfigured = () => {
    if (!isSupabaseBrowserConfigured()) {
      toast.error(
        "Supabase credentials are missing. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local."
      );
      return false;
    }
    return true;
  };

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConfigured()) return;

    const parsed = guestLoginSchema.safeParse({
      username: guestUsername,
      avatarUrl: avatarUri,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid guest username");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user: existingUser },
      } = await supabase.auth.getUser();

      if (!existingUser) {
        const { error: anonError } = await supabase.auth.signInAnonymously({
          options: {
            data: { username: parsed.data.username, avatar_url: avatarUri },
          },
        });
        if (anonError) {
          throw new Error(
            anonError.message.includes("Anonymous")
              ? "Enable 'Anonymous Sign-Ins' in your Supabase Dashboard under Authentication > Providers."
              : anonError.message
          );
        }
      }

      const res = await fetch("/api/auth/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: parsed.data.username,
          avatarUrl: avatarUri,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to enter as guest");
      }

      toast.success(`Signed in as ${parsed.data.username}`);
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Guest sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConfigured()) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) throw error;

      toast.success("Welcome back to DRAWSPACE!");
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConfigured()) return;

    const parsed = registerSchema.safeParse({
      username: regUsername,
      email: regEmail,
      password: regPassword,
      avatarUrl: avatarUri,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid registration details");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            nextPath
          )}`,
          data: {
            username: parsed.data.username,
            avatar_url: avatarUri,
          },
        },
      });
      if (error) throw error;

      if (data.session) {
        const res = await fetch("/api/auth/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: parsed.data.username,
            avatarUrl: avatarUri,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Username reservation failed");
        }
        toast.success("Account created! Entering lobby...");
        router.push(nextPath);
        router.refresh();
      } else {
        toast.success("Check your inbox to verify your email before signing in.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!ensureConfigured()) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            nextPath
          )}`,
        },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google authentication failed");
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-white/[0.1] bg-[#101115] shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
      <CardHeader className="space-y-1 text-center">
        <CardTitle className="text-2xl text-zinc-50">Welcome to Drawspace</CardTitle>
        <CardDescription>
          Continue with a saved account or join immediately as a guest.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as "guest" | "signin" | "register")}
        >
          <TabsList className="w-full">
            <TabsTrigger value="guest">
              <Sparkles className="h-3.5 w-3.5" />
              Guest
            </TabsTrigger>
            <TabsTrigger value="signin">
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </TabsTrigger>
            <TabsTrigger value="register">
              <UserPlus className="h-3.5 w-3.5" />
              Register
            </TabsTrigger>
          </TabsList>

          {/* Avatar Picker shared across Guest and Register */}
          {mode !== "signin" && (
            <div className="mt-4 space-y-2">
              <Label>Choose Avatar</Label>
              <div className="grid grid-cols-6 gap-2">
                {AVATAR_PRESETS.map((preset) => {
                  const active = selectedAvatar === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedAvatar(preset.id)}
                      title={preset.label}
                      className={`flex h-11 w-full items-center justify-center rounded-xl text-xl transition-all cursor-pointer ${
                        active
                          ? "scale-105 ring-2 ring-zinc-100 shadow-md"
                          : "opacity-75 hover:opacity-100"
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${preset.gradient[0]}, ${preset.gradient[1]})`,
                      }}
                    >
                      {preset.icon}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <TabsContent value="guest">
            <form onSubmit={handleGuestSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="guest-username">Display Username</Label>
                <Input
                  id="guest-username"
                  placeholder="e.g. alex_studio"
                  value={guestUsername}
                  onChange={(e) => setGuestUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={24}
                />
                <p className="text-[11px] text-slate-400">
                  3–24 characters. Protected against impersonating registered players.
                </p>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Continue as Guest
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="signin">
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="you@example.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="register">
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reg-username">Unique Username</Label>
                <Input
                  id="reg-username"
                  placeholder="PixelWizard"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={24}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-email">Email</Label>
                <Input
                  id="reg-email"
                  type="email"
                  placeholder="you@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-password">Password</Label>
                <Input
                  id="reg-password"
                  type="password"
                  placeholder="At least 8 characters"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Account
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-white/10" />
          <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">
            Or
          </span>
          <div className="flex-grow border-t border-white/10" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleGoogleSignIn}
          disabled={loading}
        >
          Continue with Google
        </Button>
      </CardContent>
    </Card>
  );
}
