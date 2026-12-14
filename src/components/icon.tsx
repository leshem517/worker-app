import {
  Accessibility, Ban, Banknote, Bell, BookUser, Briefcase, Building2, Bus, Camera, ChartColumn, Check, ChevronLeft, ChevronRight,
  CircleCheck, CircleHelp, CircleUserRound, ClipboardList, CheckCheck, ChevronDown, Contact, CreditCard, Ellipsis, ExternalLink, Eye, FileText, Flag,
  FolderHeart, Globe, HandHeart, Headphones, HeartPulse, House, IdCard, Image as ImageIcon, Info, Landmark, Languages, Lightbulb,
  Link2, LoaderCircle, Lock, LogOut, Map as MapIcon, MapPin, MessageCircle, MessageCircleQuestion, MessagesSquare, Mic, Moon, Palmtree, Pointer, Wifi,
  Navigation, Paperclip, PencilLine, Phone, Pill, Pin, Plus, RefreshCw, Scale, Search, Send, Share2, Shield,
  Siren, Smartphone, Sparkles, Stethoscope, Trash2, TriangleAlert, Users, UsersRound, Wallet, X,
} from "lucide-react";

// Every icon in the app, by what it means. One drawing style everywhere.
const ICONS = {
  accessibility: Accessibility, ban: Ban, bank: Landmark, bell: Bell, building: Building2, bus: Bus, camera: Camera,
  card: CreditCard, chart: ChartColumn, chat: MessageCircle, chats: MessagesSquare, check: Check, checkCircle: CircleCheck,
  checks: CheckCheck, close: X, down: ChevronDown, eye: Eye, heard: Headphones, rest: Moon, tap: Pointer, vacation: Palmtree, wifi: Wifi,
  community: UsersRound, compare: Scale, contact: Contact, doctor: Stethoscope, drive: Navigation, edit: PencilLine,
  embassy: Landmark, external: ExternalLink, file: FileText, flag: Flag, globe: Globe, health: HeartPulse, hello: HandHeart,
  help: CircleHelp, home: House, idCard: IdCard, idea: Lightbulb, image: ImageIcon, info: Info, languages: Languages,
  leave: LogOut, link: Link2, list: ClipboardList, loading: LoaderCircle, lock: Lock, map: MapIcon, mic: Mic, money: Wallet,
  more: Ellipsis, myInfo: FolderHeart, next: ChevronRight, back: ChevronLeft, paperclip: Paperclip, passport: BookUser,
  phone: Phone, pill: Pill, pin: MapPin, plus: Plus, question: MessageCircleQuestion, rates: Banknote, refresh: RefreshCw,
  search: Search, send: Send, share: Share2, shield: Shield, siren: Siren, smartphone: Smartphone, sparkles: Sparkles,
  tack: Pin, trash: Trash2, users: Users, user: CircleUserRound, warning: TriangleAlert, work: Briefcase,
};
export type IconName = keyof typeof ICONS;

// These point in the reading direction, so they turn around in Hebrew.
const DIRECTIONAL = new Set<IconName>(["back", "next", "send", "leave", "external"]);

/** An icon as big as the text around it. `lead` = it comes before words. */
export function Icon({ name, lead = false, className = "" }: { name: IconName; lead?: boolean; className?: string }) {
  const Drawing = ICONS[name];
  return (
    <Drawing
      aria-hidden="true"
      strokeWidth={1.8}
      className={`inline-block size-[1.15em] shrink-0 align-[-0.2em] ${lead ? "me-1.5" : ""} ${
        DIRECTIONAL.has(name) ? "rtl:-scale-x-100" : ""
      } ${className}`}
    />
  );
}

// Soft color families for icon tiles: neighbors on the color wheel, all pale.
const TONES = {
  violet: "from-[#ece7ff] to-[#dfe3ff] text-[#6557c7] dark:from-[#2d2750] dark:to-[#262c52] dark:text-[#b9afff]",
  blue: "from-[#e2ecff] to-[#daf0fb] text-[#3f6fb5] dark:from-[#1f2c4b] dark:to-[#1b3344] dark:text-[#9cc4f5]",
  teal: "from-[#dcf4f2] to-[#def3e6] text-[#2f7f78] dark:from-[#183635] dark:to-[#1b3829] dark:text-[#8cd8cd]",
  rose: "from-[#ffe7f0] to-[#f5e4ff] text-[#a94f83] dark:from-[#40233a] dark:to-[#352447] dark:text-[#f0aed2]",
  peach: "from-[#fff0e0] to-[#ffe6e6] text-[#a8633a] dark:from-[#3f2c20] dark:to-[#402427] dark:text-[#f2bd97]",
};
type Tone = keyof typeof TONES;
const TONE_OF: Partial<Record<IconName, Tone>> = {
  passport: "violet", idCard: "violet", home: "blue", building: "blue", drive: "blue", map: "blue", smartphone: "blue",
  file: "blue", pin: "teal", pill: "teal", money: "peach", card: "peach", contact: "peach", work: "peach", bank: "peach",
  bus: "rose", health: "rose", doctor: "rose", camera: "rose", shield: "violet", compare: "teal", idea: "peach",
  eye: "teal", wifi: "blue", tap: "peach", languages: "blue", info: "teal", leave: "rose",
};

/** An icon on a soft rounded tile. */
export function IconTile({ name, className = "size-12 text-xl" }: { name: IconName; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-2xl bg-linear-to-br ${TONES[TONE_OF[name] ?? "violet"]} ${className}`}
    >
      <Icon name={name} />
    </span>
  );
}
