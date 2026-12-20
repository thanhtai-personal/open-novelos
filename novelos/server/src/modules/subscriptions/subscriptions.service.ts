import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { CreateSubscriptionDto } from '@server/root/modules/subscriptions/dto/create-subscription.dto';

type SubscriptionPlanRow = {
  active: boolean;
  audio_access: boolean;
  duration_days: number;
  early_access: boolean;
  id: string;
  monthly_credit: number;
  name: string;
  price_vnd: number;
};

type SubscriptionRow = {
  current_period_end: string;
  id: string;
  status: string;
};

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async listPlans() {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('subscription_plans')
      .select(
        'id,name,price_vnd,duration_days,monthly_credit,early_access,audio_access,active',
      )
      .eq('active', true)
      .order('price_vnd', { ascending: true })
      .returns<SubscriptionPlanRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async createSubscription(request: Request, dto: CreateSubscriptionDto) {
    const user = await this.authService.requireUser(request);
    const plan = await this.getPlan(dto.planId);
    if (plan.price_vnd > 0) {
      throw new ForbiddenException(
        'Paid subscription activation requires verified payment',
      );
    }
    const now = new Date();
    const currentPeriodEnd = this.addDays(now, plan.duration_days);
    const client = this.supabase.createServiceRoleClient();

    await this.cancelActiveSubscriptions(user.id);
    const { data, error } = await client
      .from('subscriptions')
      .insert({
        current_period_end: currentPeriodEnd.toISOString(),
        plan_id: plan.id,
        starts_at: now.toISOString(),
        status: 'active',
        user_id: user.id,
      })
      .select('*')
      .single<SubscriptionRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getCurrentSubscription(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('subscriptions')
      .select('*,plan:subscription_plans(*)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gte('current_period_end', new Date().toISOString())
      .order('current_period_end', { ascending: false })
      .limit(1)
      .maybeSingle<SubscriptionRow>();
    if (error) throw new BadRequestException(error.message);
    return data ?? null;
  }

  async cancelCurrentSubscription(request: Request) {
    const user = await this.authService.requireUser(request);
    const current = await this.getCurrentSubscription(request);
    if (!current) throw new NotFoundException('Subscription not found');
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('subscriptions')
      .update({
        cancel_at_period_end: true,
        cancelled_at: new Date().toISOString(),
        status: 'cancelled',
      })
      .eq('id', current.id)
      .eq('user_id', user.id)
      .select('*')
      .single<SubscriptionRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  private async getPlan(planId: string): Promise<SubscriptionPlanRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('subscription_plans')
      .select(
        'id,name,price_vnd,duration_days,monthly_credit,early_access,audio_access,active',
      )
      .eq('id', planId)
      .eq('active', true)
      .maybeSingle<SubscriptionPlanRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Subscription plan not found');
    return data;
  }

  private async cancelActiveSubscriptions(userId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client
      .from('subscriptions')
      .update({
        cancel_at_period_end: true,
        cancelled_at: new Date().toISOString(),
        status: 'cancelled',
      })
      .eq('user_id', userId)
      .eq('status', 'active');
    if (error) throw new BadRequestException(error.message);
  }

  private addDays(date: Date, days: number) {
    const copy = new Date(date);
    copy.setUTCDate(copy.getUTCDate() + days);
    return copy;
  }
}
