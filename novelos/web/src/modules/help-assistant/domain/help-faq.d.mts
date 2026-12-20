import type { UiLanguage } from "../../../shared/i18n/ui-language";

export type HelpFaq = {
  id: string;
  category: Record<UiLanguage, string>;
  question: Record<UiLanguage, string>;
  answer: Record<UiLanguage, string>;
  keywords: string[];
};

export const HELP_FAQS: HelpFaq[];
export function filterHelpFaqsForRoute(faqs: HelpFaq[], href: string): HelpFaq[];
export function searchHelpFaqs(
  faqs: HelpFaq[],
  query: string,
  language: UiLanguage,
): HelpFaq[];
