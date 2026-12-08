"use client";

import React, { useEffect, useState } from "react";
import { Cake, Send, Sparkles, PartyPopper, MessageCircleHeart } from "lucide-react";
import { Avatar, Badge, Btn, Card, CardHeader } from "@/components/ui";
import { Modal, inputCls, useToast } from "@/components/interactive";

export interface BirthdayWish {
  id: number;
  senderUserId: number;
  senderName: string;
  senderAvatar: string | null;
  message: string;
  createdAt: string;
}

export interface BirthdayMember {
  userId: number;
  name: string;
  code: string;
  dept: string;
  title: string;
  avatarUrl: string | null;
  dob: string;
  nextBirthday: string;
  displayDate: string;
  daysUntil: number;
  isToday: boolean;
  isSoon: boolean;
  wishes: BirthdayWish[];
  wishedByMe: boolean;
}

function MemberAvatar({ name, avatarUrl, size = "md" }: { name: string; avatarUrl: string | null; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "h-7 w-7" : "h-9 w-9";
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${cls} rounded-full object-cover ring-1 ring-slate-200 shrink-0`}
      />
    );
  }
  return <Avatar name={name} />;
}

export function BirthdayHomeSection({ variant = "both" }: { variant?: "banner" | "list" | "both" }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [highlights, setHighlights] = useState<BirthdayMember[]>([]);
  const [upcoming, setUpcoming] = useState<BirthdayMember[]>([]);
  const [activeMember, setActiveMember] = useState<BirthdayMember | null>(null);
  const [wishText, setWishText] = useState("");
  const [sending, setSending] = useState(false);

  const fetchBirthdays = async () => {
    try {
      const res = await fetch(`/api/birthdays?_t=${Date.now()}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.success) {
        setHighlights(json.highlights || []);
        setUpcoming(json.upcoming || []);
        if (activeMember) {
          const updated = (json.upcoming || []).find((m: BirthdayMember) => m.userId === activeMember.userId);
          if (updated) setActiveMember(updated);
        }
      }
    } catch (err) {
      console.error("Failed to load birthdays:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBirthdays();
  }, []);

  const openWishModal = (member: BirthdayMember) => {
    setActiveMember(member);
    setWishText(
      member.isToday
        ? `Happy Birthday, ${member.name.split(" ")[0]}! Wishing you a fantastic year ahead!`
        : `Wishing you a very Happy Birthday in advance, ${member.name.split(" ")[0]}!`
    );
  };

  const handleSendWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMember || !wishText.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/birthdays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientUserId: activeMember.userId,
          message: wishText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send wish");

      toast(json.message || "Birthday wish sent!");
      setWishText("");
      await fetchBirthdays();
    } catch (err: any) {
      toast(err.message || "Failed to send wish");
    } finally {
      setSending(false);
    }
  };

  if (loading) return null;

  return (
    <>
      {/* Home Page Highlight Banner for Birthdays Today or Within 2 Days */}
      {(variant === "banner" || variant === "both") && highlights.length > 0 && (
        <div className="mb-6 rounded-xl border border-pink-200 bg-gradient-to-r from-pink-50 via-rose-50 to-amber-50 p-4 shadow-2xs">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-pink-500 text-white shadow-xs">
              <PartyPopper className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-rose-950">
                Birthday Celebrations {highlights.some((h) => h.isToday) ? "Today!" : "Coming Up in 2 Days!"}
              </h3>
              <p className="text-xs text-rose-800/80">
                Send your warm wishes to your teammates
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {highlights.map((m) => (
              <div
                key={m.userId}
                className="flex items-center justify-between gap-3 rounded-xl border border-pink-200/80 bg-white/90 p-3 shadow-2xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MemberAvatar name={m.name} avatarUrl={m.avatarUrl} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{m.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {m.dept} ·{" "}
                      <span className="font-semibold text-pink-700">
                        {m.isToday ? "Today!" : m.daysUntil === 1 ? "Tomorrow" : `In 2 days (${m.displayDate})`}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openWishModal(m)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-pink-700 transition"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{m.wishedByMe ? "Wished" : "Wish"}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Birthdays Card (All Organization Members) */}
      {(variant === "list" || variant === "both") && (
      <Card className="mt-6">
        <CardHeader
          title="Upcoming Birthdays"
          desc="Celebrate with everyone in your organization and send birthday wishes"
          action={<Cake className="h-4 w-4 text-pink-500" />}
        />

        {upcoming.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No upcoming birthdays recorded yet. Members can add their date of birth in their profile or onboarding form.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {upcoming.map((m) => (
              <li
                key={m.userId}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar name={m.name} avatarUrl={m.avatarUrl} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-slate-900 truncate">{m.name}</p>
                      {m.isToday ? (
                        <Badge tone="rose">Today 🎉</Badge>
                      ) : m.daysUntil === 1 ? (
                        <Badge tone="amber">Tomorrow</Badge>
                      ) : m.daysUntil === 2 ? (
                        <Badge tone="amber">In 2 days</Badge>
                      ) : (
                        <Badge tone="slate">{m.displayDate}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {m.dept} · {m.title}
                      {m.wishes.length > 0 && ` · ${m.wishes.length} wish${m.wishes.length > 1 ? "es" : ""}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    {m.isToday
                      ? "Birthday today"
                      : m.daysUntil === 1
                      ? "1 day left"
                      : `${m.daysUntil} days left`}
                  </span>
                  <Btn
                    size="sm"
                    variant={m.wishedByMe ? "outline" : "solid"}
                    icon={MessageCircleHeart}
                    onClick={() => openWishModal(m)}
                  >
                    {m.wishedByMe ? `Wishes (${m.wishes.length})` : "Send Wish"}
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      )}

      {/* Send & View Birthday Wishes Modal */}
      <Modal
        open={!!activeMember}
        onClose={() => setActiveMember(null)}
        title={activeMember ? `Birthday Wishes for ${activeMember.name}` : "Birthday Wishes"}
        desc={
          activeMember
            ? `${activeMember.dept} · ${activeMember.isToday ? "Birthday Today!" : `${activeMember.displayDate} (in ${activeMember.daysUntil} days)`}`
            : ""
        }
      >
        {activeMember && (
          <div className="space-y-5">
            <form onSubmit={handleSendWish} className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Write a birthday wish
              </label>
              <textarea
                rows={3}
                required
                className={inputCls}
                placeholder={`Write a warm birthday message for ${activeMember.name}...`}
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
              />
              <div className="flex justify-end">
                <Btn type="submit" size="sm" icon={Send} disabled={sending}>
                  {sending ? "Sending..." : "Send Birthday Wish"}
                </Btn>
              </div>
            </form>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Team Wishes ({activeMember.wishes.length})
              </h4>

              {activeMember.wishes.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  No wishes yet. Be the first to wish {activeMember.name.split(" ")[0]}!
                </p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {activeMember.wishes.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <MemberAvatar name={w.senderName} avatarUrl={w.senderAvatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">{w.senderName}</span>
                          <span className="text-[10px] text-slate-400">
                            {w.createdAt.split(" ")[0]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{w.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
