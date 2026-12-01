import { Award, BadgeCheck, Briefcase, Building2, CircleHelp, Coins, GalleryHorizontal, Globe2, HandHelping, Landmark, Megaphone, Newspaper, Quote, School, Settings, Star, Users, type LucideIcon } from "lucide-react";

/** The icon of each content type (schema.ts names them), for the panel's menu and overview */
export const ICONS: Record<string, LucideIcon> = {
  settings: Settings,
  megaphone: Megaphone,
  gallery: GalleryHorizontal,
  globe: Globe2,
  hand: HandHelping,
  badge: BadgeCheck,
  landmark: Landmark,
  building: Building2,
  users: Users,
  quote: Quote,
  star: Star,
  newspaper: Newspaper,
  help: CircleHelp,
  school: School,
  coins: Coins,
  briefcase: Briefcase,
  award: Award,
};
