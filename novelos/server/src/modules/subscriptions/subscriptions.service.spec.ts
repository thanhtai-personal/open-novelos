import { ForbiddenException } from '@nestjs/common';
import { SubscriptionsService } from '@server/root/modules/subscriptions/subscriptions.service';

type PlanResult = {
  data: {
    active: boolean;
    audio_access: boolean;
    duration_days: number;
    early_access: boolean;
    id: string;
    monthly_credit: number;
    name: string;
    price_vnd: number;
  };
  error: null;
};

class PlanQuery {
  constructor(private readonly result: PlanResult) {}

  select(...args: unknown[]): this {
    void args;
    return this;
  }

  eq(...args: unknown[]): this {
    void args;
    return this;
  }

  maybeSingle(): Promise<PlanResult> {
    return Promise.resolve(this.result);
  }
}

describe('SubscriptionsService.createSubscription', () => {
  it('rejects a paid plan before changing any subscription state', async () => {
    const planQuery = new PlanQuery({
      data: {
        active: true,
        audio_access: true,
        duration_days: 30,
        early_access: true,
        id: 'paid-plan',
        monthly_credit: 100,
        name: 'Paid',
        price_vnd: 99_000,
      },
      error: null,
    });
    const from = jest.fn((table: string) => {
      if (table === 'subscription_plans') return planQuery;
      throw new Error(`Unexpected table access: ${table}`);
    });
    const service = new SubscriptionsService(
      { requireUser: jest.fn().mockResolvedValue({ id: 'user-1' }) } as never,
      { createServiceRoleClient: () => ({ from }) } as never,
    );

    await expect(
      service.createSubscription({} as never, { planId: 'paid-plan' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).not.toHaveBeenCalledWith('subscriptions');
  });
});
