"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Plus,
  Share2,
  Terminal,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getInitials } from "@/lib/geo";
import type { FamilyCircle } from "@/lib/types";
import type { DeviceProfile } from "@/hooks/use-device-tracker";

const COLOR_OPTIONS = ["#007aff", "#34c759", "#ff9f0a", "#ff3b30", "#5e5ce6", "#00b4d8"];

interface CircleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeCircle: FamilyCircle;
  profile: DeviceProfile;
  onUpdateProfile: (profile: DeviceProfile) => void;
  onSwitchCircle: (circle: FamilyCircle) => void;
}

export function CircleModal({
  open,
  onOpenChange,
  activeCircle,
  profile,
  onUpdateProfile,
  onSwitchCircle,
}: CircleModalProps) {
  const [newCircleName, setNewCircleName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?circle=${encodeURIComponent(activeCircle.id)}`
      : `/?circle=${encodeURIComponent(activeCircle.id)}`;

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const curlSnippet = `curl -X POST ${origin}/api/locations \\
  -H "Content-Type: application/json" \\
  -d '{
    "circleId": "${activeCircle.id}",
    "memberId": "dad-phone",
    "name": "Dad Mobile",
    "lat": 23.0355,
    "lng": 72.5485,
    "accuracyM": 8,
    "speedKmh": 44,
    "heading": 128,
    "batteryLevel": 82,
    "isCharging": true,
    "networkType": "5G"
  }'`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Join ${activeCircle.name} on KinMap`,
          text: `Track live location, speed & distance in "${activeCircle.name}" (Code: ${activeCircle.inviteCode})`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported; fall back to copy
      }
    }
    copyText("link", shareUrl);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCircleName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCircleName.trim(),
          centerLat: activeCircle.centerLat,
          centerLng: activeCircle.centerLng,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create circle");
      onSwitchCircle(data.circle);
      setNewCircleName("");
      setFeedback({
        type: "ok",
        text: `Created "${data.circle.name}" · Code: ${data.circle.inviteCode}`,
      });
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: joinCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invite code not found");
      onSwitchCircle(data.circle);
      setJoinCode("");
      setFeedback({ type: "ok", text: `Joined "${data.circle.name}"` });
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setFeedback(null);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Sticky Header */}
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/14 text-primary">
              <Users className="h-4 w-4" />
            </span>
            <span>Family Circle &amp; Settings</span>
          </DialogTitle>
          <DialogDescription>
            Share your invite link, customize your live pin, or push GPS updates via REST API.
          </DialogDescription>
        </DialogHeader>

        {/* Sticky iOS Segmented Control + Scrollable Body */}
        <Tabs defaultValue="circle" className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 px-5 pb-3.5">
            <TabsList>
              <TabsTrigger value="circle">Circle</TabsTrigger>
              <TabsTrigger value="device">My Pin</TabsTrigger>
              <TabsTrigger value="api">REST API</TabsTrigger>
            </TabsList>
          </div>

          <div className="hud-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {/* TAB 1: CIRCLE & INVITE */}
            <TabsContent value="circle" className="space-y-4">
              {/* Active Circle Grouped Card */}
              <div className="overflow-hidden rounded-[22px] bg-card/85 ring-1 ring-border/60 divide-y divide-border/60">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Active Circle
                    </div>
                    <div className="truncate text-[16px] font-bold tracking-tight mt-0.5">
                      {activeCircle.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText("code", activeCircle.inviteCode)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/12 px-3 py-1.5 font-mono text-[12px] font-bold text-primary transition-colors hover:bg-primary/20 cursor-pointer"
                    title="Tap to copy invite code"
                  >
                    <span>{activeCircle.inviteCode}</span>
                    {copiedKey === "code" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={shareUrl}
                      className="h-9 rounded-full bg-secondary/70 border-transparent font-mono text-[11.5px]"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => copyText("link", shareUrl)}
                      className="h-9 shrink-0 rounded-full px-3.5"
                    >
                      {copiedKey === "link" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === "link" ? "Copied" : "Copy"}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      Open on another device and tap the GPS arrow to track live together.
                    </p>
                    <Button
                      size="sm"
                      onClick={handleNativeShare}
                      className="h-8 shrink-0 rounded-full px-3 text-[11.5px]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </Button>
                  </div>
                </div>
              </div>

              {/* Join / Create Grouped Card */}
              <div className="overflow-hidden rounded-[22px] bg-card/85 ring-1 ring-border/60 divide-y divide-border/60">
                <form onSubmit={handleJoin} className="px-4 py-3.5 space-y-2">
                  <label className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                    <UserPlus className="h-3.5 w-3.5 text-primary" />
                    Join with Invite Code
                  </label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="KIN-DEMO"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      className="h-9 rounded-full bg-secondary/70 border-transparent font-mono text-xs uppercase tracking-wider"
                    />
                    <Button
                      type="submit"
                      disabled={busy || !joinCode.trim()}
                      variant="secondary"
                      className="h-9 shrink-0 rounded-full px-4 text-xs font-bold"
                    >
                      Join
                    </Button>
                  </div>
                </form>

                <form onSubmit={handleCreate} className="px-4 py-3.5 space-y-2">
                  <label className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                    <Plus className="h-3.5 w-3.5 text-primary" />
                    Create New Private Circle
                  </label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g. Weekend Road Trip"
                      value={newCircleName}
                      onChange={(e) => setNewCircleName(e.target.value)}
                      className="h-9 rounded-full bg-secondary/70 border-transparent text-xs"
                    />
                    <Button
                      type="submit"
                      disabled={busy || newCircleName.trim().length < 2}
                      className="h-9 shrink-0 rounded-full px-4 text-xs font-bold"
                    >
                      Create
                    </Button>
                  </div>
                </form>
              </div>

              {feedback && (
                <div
                  className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[12px] font-semibold ${
                    feedback.type === "ok"
                      ? "bg-emerald-500/14 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/14 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {feedback.type === "ok" && <Check className="h-4 w-4 shrink-0" />}
                  <span>{feedback.text}</span>
                </div>
              )}
            </TabsContent>

            {/* TAB 2: MY DEVICE PIN */}
            <TabsContent value="device" className="space-y-4">
              {/* Live Map Pin Preview */}
              <div className="flex items-center gap-4 rounded-[22px] bg-card/85 p-4 ring-1 ring-border/60">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <span
                    className="gps-pulse-ring absolute inset-0 rounded-full opacity-30"
                    style={{ backgroundColor: profile.color }}
                  />
                  <div
                    className="relative flex h-12 w-12 items-center justify-center rounded-full border-3 border-white text-sm font-extrabold text-white shadow-lg"
                    style={{ backgroundColor: profile.color }}
                  >
                    {getInitials(profile.name || "ME")}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold tracking-tight">
                    {profile.name.trim() || "My Device"}
                  </div>
                  <div className="text-[11.5px] text-muted-foreground">
                    Live preview of your pin on the family map
                  </div>
                  <div className="mt-1 font-mono text-[10.5px] text-muted-foreground">
                    ID: {profile.memberId}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-[22px] bg-card/85 ring-1 ring-border/60 divide-y divide-border/60">
                <div className="px-4 py-3.5 space-y-2">
                  <label className="flex items-center gap-1.5 text-[12px] font-semibold">
                    <UserRound className="h-3.5 w-3.5 text-primary" />
                    Display Name
                  </label>
                  <Input
                    value={profile.name}
                    onChange={(e) => onUpdateProfile({ ...profile, name: e.target.value })}
                    placeholder="Enter your name"
                    maxLength={32}
                    className="h-10 rounded-full bg-secondary/70 border-transparent text-sm"
                  />
                </div>

                <div className="px-4 py-3.5 space-y-2.5">
                  <label className="block text-[12px] font-semibold">Pin Accent Color</label>
                  <div className="flex items-center justify-between gap-2">
                    {COLOR_OPTIONS.map((hex) => {
                      const active = profile.color === hex;
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateProfile({ ...profile, color: hex })}
                          className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-all cursor-pointer ${
                            active ? "scale-110 ring-3 ring-primary/30 shadow-md" : "opacity-85 hover:opacity-100 hover:scale-105"
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Select color ${hex}`}
                        >
                          {active && <Check className="h-4 w-4 text-white stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 3: REST API */}
            <TabsContent value="api" className="space-y-3.5">
              <div className="rounded-[20px] bg-primary/10 p-3.5 ring-1 ring-primary/20 text-[12px] leading-relaxed text-foreground">
                Push live GPS coordinates, accuracy, speed, heading, battery, and charging updates
                from any phone script or companion app directly to{" "}
                <code className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  POST /api/locations
                </code>
                .
              </div>

              <div className="overflow-hidden rounded-[20px] bg-[#0d1117] ring-1 ring-white/10">
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-300">
                    <Terminal className="h-3.5 w-3.5 text-sky-400" />
                    cURL Example
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("curl", curlSnippet)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 cursor-pointer"
                  >
                    {copiedKey === "curl" ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === "curl" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="hud-scroll max-h-56 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
                  {curlSnippet}
                </pre>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
