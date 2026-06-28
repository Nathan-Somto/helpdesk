"use client";

import { useState, useEffect } from "react";
import { useOrganizationList, useClerk } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ArrowRight, Check, Loader2, Plus, X } from "lucide-react";

type Step = 1 | 2 | 3;

function Logo() {
  return (
    <div className="flex items-center">
      <span className="font-mono font-bold text-xl bg-primary text-primary-foreground px-2 py-1 border-2 border-border shadow-sm">
        help
      </span>
      <span className="font-mono font-bold text-xl px-2 py-1 border-2 border-l-0 border-border shadow-sm">
        desk
      </span>
    </div>
  );
}

export default function OnboardingPage() {
  const clerk = useClerk();
  const { createOrganization, setActive, userMemberships, isLoaded } =
    useOrganizationList({ userMemberships: { infinite: true } });

  const [step, setStep] = useState<Step>(1);
  const [workspaceName, setWorkspaceName] = useState("");
  const [emails, setEmails] = useState<string[]>([""]);
  const [loading, setLoading] = useState(false);
  const [checkingOrgs, setCheckingOrgs] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // If user already has an org (from Clerk's built-in flow), skip step 1
  useEffect(() => {
    if (!isLoaded) return;
    const orgs = userMemberships?.data ?? [];
    if (orgs.length > 0 && step === 1) {
      setActive?.({ organization: orgs[0].organization.id });
      setStep(3); // Org already created, go straight to done
    }
    setCheckingOrgs(false);
  }, [isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleCreateWorkspace() {
    if (!workspaceName.trim() || !createOrganization || !setActive) return;
    setLoading(true);
    setError(null);
    try {
      const org = await createOrganization({ name: workspaceName.trim() });
      await setActive({ organization: org.id });
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create workspace");
    } finally {
      setLoading(false);
    }
  }

  async function handleFinish() {
    setLoading(true);
    try {
      // Force a JWT refresh so the proxy sees the updated orgId in the cookie
      // Force a fresh JWT so the proxy sees the updated org_id in the cookie
      await clerk.session?.getToken({ skipCache: true });
      window.location.href = "/inbox";
    } catch {
      window.location.href = "/inbox";
    }
  }

  if (checkingOrgs) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      {/* Logo */}
      <div className="mb-10">
        <Logo />
      </div>

      <div className="w-full max-w-md">
        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8">
          {([1, 2, 3] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={cn(
                  "w-8 h-8 border-2 border-border flex items-center justify-center text-sm font-bold transition-colors",
                  step > s
                    ? "bg-primary text-primary-foreground border-primary"
                    : step === s
                      ? "bg-foreground text-background"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {step > s ? <Check className="w-4 h-4" /> : s}
              </div>
              {i < 2 && (
                <div
                  className={cn(
                    "h-0.5 w-12 transition-colors",
                    step > s ? "bg-primary" : "bg-border"
                  )}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: Create workspace */}
        {step === 1 && (
          <div className="border-2 border-border bg-card p-8 shadow-lg">
            <h1 className="text-2xl font-bold mb-1">Create your workspace</h1>
            <p className="text-muted-foreground mb-6">
              Give your team&apos;s helpdesk a name.
            </p>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="workspace-name">Workspace name</Label>
                <Input
                  id="workspace-name"
                  placeholder="Acme Corp"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateWorkspace();
                  }}
                  className="border-2 border-border"
                />
              </div>
              {error && (
                <p className="text-sm text-destructive font-medium">{error}</p>
              )}
              <Button
                onClick={handleCreateWorkspace}
                disabled={!workspaceName.trim() || loading}
                className="w-full border-2 border-border shadow-md font-bold"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    Continue <ArrowRight className="w-4 h-4 ml-2" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Invite teammates */}
        {step === 2 && (
          <div className="border-2 border-border bg-card p-8 shadow-lg">
            <h1 className="text-2xl font-bold mb-1">Invite your team</h1>
            <p className="text-muted-foreground mb-6">
              Add teammates now or skip — you can always invite later.
            </p>
            <div className="space-y-3 mb-4">
              {emails.map((email, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    type="email"
                    placeholder="colleague@company.com"
                    value={email}
                    onChange={(e) => {
                      const next = [...emails];
                      next[i] = e.target.value;
                      setEmails(next);
                    }}
                    className="border-2 border-border"
                  />
                  {emails.length > 1 && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="border-2 border-border shrink-0"
                      onClick={() =>
                        setEmails(emails.filter((_, j) => j !== i))
                      }
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="border-2 border-border font-medium"
                onClick={() => setEmails([...emails, ""])}
              >
                <Plus className="w-4 h-4 mr-1" /> Add another
              </Button>
            </div>
            {error && (
              <p className="text-sm text-destructive font-medium mb-3">
                {error}
              </p>
            )}
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 border-2 border-border font-bold"
                onClick={() => setStep(3)}
              >
                Skip
              </Button>
              <Button
                className="flex-1 border-2 border-border shadow-md font-bold"
                onClick={() => setStep(3)}
                disabled={loading}
              >
                <>
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </>
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Done */}
        {step === 3 && (
          <div className="border-2 border-border bg-card p-8 shadow-lg text-center">
            <div className="w-16 h-16 bg-primary border-2 border-border flex items-center justify-center mx-auto mb-4 shadow-md">
              <Check className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold mb-1">You&apos;re all set!</h1>
            <p className="text-muted-foreground mb-8">
              Your workspace is ready. Let&apos;s go to your inbox.
            </p>
            {error && (
              <p className="text-sm text-destructive font-medium mb-4">
                {error}
              </p>
            )}
            <Button
              onClick={handleFinish}
              disabled={loading}
              className="w-full border-2 border-border shadow-md font-bold text-base py-6"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Go to Inbox <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </div>
        )}

        <p className="text-center text-sm text-muted-foreground mt-6">
          Step {step} of 3
        </p>
      </div>
    </div>
  );
}
