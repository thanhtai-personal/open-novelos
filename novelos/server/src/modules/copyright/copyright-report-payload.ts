import type { Request } from 'express';
import type { CreateCopyrightReportDto } from '@server/root/modules/copyright/dto/create-copyright-report.dto';

export type CopyrightReportInsert = {
  copied_content: string;
  email: string;
  full_name: string;
  infringement_url: string;
  ip_address: string | null;
  note: string | null;
  screenshot_url: string | null;
  status: 'new';
  user_agent: string | null;
};

export function buildCopyrightReportInsert(
  dto: CreateCopyrightReportDto,
  request: Request,
): CopyrightReportInsert {
  return {
    copied_content: dto.copiedContent.trim(),
    email: dto.email.trim().toLowerCase(),
    full_name: dto.fullName.trim(),
    infringement_url: dto.infringementUrl.trim(),
    ip_address: readIpAddress(request),
    note: normalizeOptionalText(dto.note),
    screenshot_url: normalizeOptionalText(dto.screenshotUrl),
    status: 'new',
    user_agent: readUserAgent(request),
  };
}

function normalizeOptionalText(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function readIpAddress(request: Request): string | null {
  const forwardedFor = request.get('x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0]?.trim() || null;
  return request.ip ?? null;
}

function readUserAgent(request: Request): string | null {
  return request.get('user-agent') ?? null;
}
