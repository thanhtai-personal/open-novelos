export type NovelOsRuleSection = {
  id: string;
  titleVi: string;
  titleEn: string;
  bodyVi: string[];
  bodyEn: string[];
};

export type NovelOsRuleSource = {
  authority: string;
  labelVi: string;
  labelEn: string;
  href: string;
};

export const NOVEL_OS_RULES_UPDATED_AT: string;
export const NATIONAL_SOVEREIGNTY_STATEMENT_VI: string;
export const NATIONAL_SOVEREIGNTY_STATEMENT_EN: string;
export const NOVEL_OS_RULE_SECTIONS: NovelOsRuleSection[];
export const NOVEL_OS_RULE_SOURCES: NovelOsRuleSource[];
