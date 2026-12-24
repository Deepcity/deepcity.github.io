import type { Props } from "astro";
import IconMail from "@/assets/icons/IconMail.svg";
import IconGitHub from "@/assets/icons/IconGitHub.svg";
import IconBrandX from "@/assets/icons/IconBrandX.svg";
import IconWhatsapp from "@/assets/icons/IconWhatsapp.svg";
import IconFacebook from "@/assets/icons/IconFacebook.svg";
import IconTelegram from "@/assets/icons/IconTelegram.svg";
import IconPinterest from "@/assets/icons/IconPinterest.svg";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { useTranslations } from "@/i18n/translations";

export interface Social {
  name: string;
  href: string;
  linkTitle: string;
  icon: (_props: Props) => Element;
}

export function getSocials(locale: Locale = DEFAULT_LOCALE): Social[] {
  const t = useTranslations(locale);
  return [
    {
      name: "GitHub",
      href: "https://github.com/Deepcity",
      linkTitle: t.socials.githubTitle,
      icon: IconGitHub,
    },
    {
      name: "Mail",
      href: "mailto:f1159472899@163.com",
      linkTitle: t.socials.mailTitle,
      icon: IconMail,
    },
  ];
}

export function getShareLinks(locale: Locale = DEFAULT_LOCALE): Social[] {
  const t = useTranslations(locale);
  return [
    {
      name: "WhatsApp",
      href: "https://wa.me/?text=",
      linkTitle: t.share.whatsapp,
      icon: IconWhatsapp,
    },
    {
      name: "Facebook",
      href: "https://www.facebook.com/sharer.php?u=",
      linkTitle: t.share.facebook,
      icon: IconFacebook,
    },
    {
      name: "X",
      href: "https://x.com/intent/post?url=",
      linkTitle: t.share.x,
      icon: IconBrandX,
    },
    {
      name: "Telegram",
      href: "https://t.me/share/url?url=",
      linkTitle: t.share.telegram,
      icon: IconTelegram,
    },
    {
      name: "Pinterest",
      href: "https://pinterest.com/pin/create/button/?url=",
      linkTitle: t.share.pinterest,
      icon: IconPinterest,
    },
    {
      name: "Mail",
      href: "mailto:?subject=See%20this%20post&body=",
      linkTitle: t.share.mail,
      icon: IconMail,
    },
  ];
}

export const SOCIALS: Social[] = getSocials(DEFAULT_LOCALE);

export const SHARE_LINKS: Social[] = getShareLinks(DEFAULT_LOCALE);
