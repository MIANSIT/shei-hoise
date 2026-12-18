import type { IconType } from "react-icons";
import {
  FaFacebookF,
  FaInstagram,
  FaTiktok,
  FaYoutube,
  FaLinkedinIn,
  FaPinterestP,
  FaTelegramPlane,
  FaWhatsapp,
  FaGlobe,
  FaLink,
} from "react-icons/fa";
import { FaXTwitter } from "react-icons/fa6";
import type { SocialPlatformKey } from "@/lib/social/socialPlatforms";

const ICONS: Record<SocialPlatformKey, IconType> = {
  facebook: FaFacebookF,
  instagram: FaInstagram,
  tiktok: FaTiktok,
  youtube: FaYoutube,
  x: FaXTwitter,
  linkedin: FaLinkedinIn,
  pinterest: FaPinterestP,
  telegram: FaTelegramPlane,
  whatsapp: FaWhatsapp,
  website: FaGlobe,
  other: FaLink,
};

interface SocialIconProps {
  platform: SocialPlatformKey;
  className?: string;
  size?: number;
}

/** The platform's real brand logo (react-icons). */
export function SocialIcon({ platform, className, size }: SocialIconProps) {
  const Icon = ICONS[platform];
  return <Icon className={className} size={size} aria-hidden="true" />;
}
