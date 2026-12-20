import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { UnlockChapterDto } from '@server/root/modules/wallet/dto/unlock-chapter.dto';
import {
  mapStoryFavorite,
  type StoryFavoriteRow,
} from '@server/root/modules/wallet/story-favorite';

type WalletRow = {
  locked_balance: number;
  id?: string;
  user_id: string;
  balance: number;
  updated_at?: string;
};

type WalletTransactionRow = Record<string, unknown>;

type StoryLookupRow = {
  id: string;
};

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

@Injectable()
export class WalletService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async getWallet(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('wallets')
      .select('id,user_id,balance,locked_balance,updated_at')
      .eq('user_id', user.id)
      .maybeSingle<WalletRow>();
    if (error) throw new BadRequestException(error.message);
    return data ?? { user_id: user.id, balance: 0, locked_balance: 0 };
  }

  async listTransactions(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('wallet_transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)
      .returns<WalletTransactionRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async unlockChapter(request: Request, dto: UnlockChapterDto) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('unlock_chapter_for_user', {
      p_user_id: user.id,
      p_chapter_id: dto.chapterId,
      p_idempotency_key: dto.idempotencyKey ?? null,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async listPurchasedChapters(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_purchases')
      .select(
        'id,purchased_at,chapter:chapters(id,title,slug,chapter_number,story_id)',
      )
      .eq('user_id', user.id)
      .order('purchased_at', { ascending: false });
    if (error) throw new BadRequestException(error.message);
    return (data ?? []) as unknown[];
  }

  async listFavoriteStories(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_favorites')
      .select(
        'id,story_id,created_at,story:stories(id,title,slug,status,cover_url)',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .returns<StoryFavoriteRow[]>();
    if (error) throw new BadRequestException(error.message);
    return (data ?? []).map(mapStoryFavorite);
  }

  async favoriteStory(request: Request, storySlug: string) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const story = await this.findStoryBySlug(storySlug);
    const { error } = await client
      .from('story_favorites')
      .upsert(
        { user_id: user.id, story_id: story.id },
        { onConflict: 'user_id,story_id' },
      );
    if (error) throw new BadRequestException(error.message);
    return { favorite: true, storyId: story.id, storySlug };
  }

  async unfavoriteStory(request: Request, storySlug: string) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const story = await this.findStoryBySlug(storySlug);
    const { error } = await client
      .from('story_favorites')
      .delete()
      .eq('user_id', user.id)
      .eq('story_id', story.id);
    if (error) throw new BadRequestException(error.message);
    return { favorite: false, storyId: story.id, storySlug };
  }

  private async findStoryBySlug(storySlug: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select('id')
      .eq('slug', storySlug)
      .eq('is_public', true)
      .maybeSingle<StoryLookupRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Story not found');
    return data;
  }
}
