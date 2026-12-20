import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { buildCopyrightReportInsert } from '@server/root/modules/copyright/copyright-report-payload';
import type { CreateCopyrightReportDto } from '@server/root/modules/copyright/dto/create-copyright-report.dto';

type CopyrightReportRow = {
  id: string;
  status: string;
};

@Injectable()
export class CopyrightService {
  constructor(private readonly supabase: SupabaseService) {}

  async createReport(request: Request, dto: CreateCopyrightReportDto) {
    if (!dto.consentToProcess) {
      throw new BadRequestException('Consent is required');
    }

    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('copyright_reports')
      .insert(buildCopyrightReportInsert(dto, request))
      .select('id,status')
      .single<CopyrightReportRow>();
    if (error) throw new BadRequestException(error.message);

    return data;
  }
}
