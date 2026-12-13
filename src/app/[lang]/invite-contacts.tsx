"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Contact = { name: string; tel: string };
type Labels = {
  inviteContacts: string;
  inviteHint: string;
  whatsapp: string;
  sms: string;
  contactsNotSupported: string;
  noPhone: string;
  shareText: string;
  error: string;
};

// The phone's contact picker (Android Chrome). Not every browser has it.
type ContactsApi = { select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };

// Israeli numbers in international form for WhatsApp ("054..." → "97254...").
function waNumber(tel: string) {
  let digits = tel.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) digits = `972${digits.slice(1)}`;
  return digits;
}

// Pick friends from the phone's contacts and send each an invitation link on
// WhatsApp or SMS. The contacts stay on the phone: nothing is uploaded.
export function InviteContacts({ labels }: { labels: Labels }) {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [text, setText] = useState("");

  async function inviteText() {
    if (text) return text;
    const { data: code, error } = await createClient().rpc("my_contact_code");
    if (error || !code) throw new Error("no code");
    const message = `${labels.shareText} ${window.location.origin}/add/${code}`;
    setText(message);
    return message;
  }

  async function pick() {
    setNote(null);
    const api = (navigator as Navigator & { contacts?: ContactsApi }).contacts;
    try {
      const message = await inviteText();
      if (!api?.select) {
        // iPhone and computers: no contact picker; open the share menu instead.
        setNote(labels.contactsNotSupported);
        if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
          await navigator.share({ text: message }).catch(() => {});
        }
        return;
      }
      const picked = await api.select(["name", "tel"], { multiple: true });
      setContacts(
        picked.map((c) => ({ name: c.name?.[0] ?? c.tel?.[0] ?? "?", tel: c.tel?.[0] ?? "" })).slice(0, 50),
      );
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") setNote(labels.error);
    }
  }

  const button = "flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold";
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={pick}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-brand-soft px-5 font-semibold text-brand"
      >
        <Icon name="users" lead />{labels.inviteContacts}
      </button>
      {contacts && contacts.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">{labels.inviteHint}</p>
          <ul className="flex flex-col gap-2">
            {contacts.map((c, i) => (
              <li key={`${c.tel}-${i}`} className="flex items-center gap-2 rounded-xl bg-background p-2 shadow-soft">
                <span className="flex min-w-0 flex-1 flex-col">
                  <bdi className="truncate font-semibold">{c.name}</bdi>
                  <bdi dir="ltr" className="truncate text-xs text-muted">{c.tel || labels.noPhone}</bdi>
                </span>
                {c.tel && (
                  <>
                    <a
                      href={`https://wa.me/${waNumber(c.tel)}?text=${encodeURIComponent(text)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${button} bg-[#25d366] text-white`}
                    >
                      {labels.whatsapp}
                    </a>
                    <a
                      href={`sms:${c.tel.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(text)}`}
                      className={`${button} bg-brand text-white`}
                    >
                      {labels.sms}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}
    </div>
  );
}
