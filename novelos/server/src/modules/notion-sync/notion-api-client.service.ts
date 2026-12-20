import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';

type JsonObject = Record<string, unknown>;

export type NotionOAuthToken = {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresIn: number | null;
  workspaceId: string;
  workspaceName: string | null;
  workspaceIcon: string | null;
  owner: JsonObject;
};

@Injectable()
export class NotionApiClientService {
  private lastApiRequestAt = 0;
  private apiRequestQueue: Promise<void> = Promise.resolve();

  constructor(private readonly config: AppConfigService) {}

  async exchangeCode(code: string): Promise<NotionOAuthToken> {
    const redirectUri = this.config.notionOAuthCallbackUrl;
    const payload = await this.requestOAuthToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });
    return mapOAuthToken(payload);
  }

  async refreshAccessToken(refreshToken: string): Promise<NotionOAuthToken> {
    return mapOAuthToken(
      await this.requestOAuthToken({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    );
  }

  async searchPages(token: string, query = ''): Promise<JsonObject[]> {
    const results: JsonObject[] = [];
    let startCursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const response = await this.request<JsonObject>(token, '/search', {
        method: 'POST',
        body: JSON.stringify({
          query: query.trim() || undefined,
          filter: { property: 'object', value: 'page' },
          page_size: 100,
          start_cursor: startCursor,
        }),
      });
      const resultsPage = arrayField(response, 'results');
      results.push(...resultsPage);
      if (response.has_more !== true) {
        break;
      }
      if (typeof response.next_cursor !== 'string') {
        throw notionGatewayError('NOTION_SEARCH_CURSOR_MISSING');
      }
      if (page === 9) {
        throw notionGatewayError('NOTION_SEARCH_LIMIT_EXCEEDED');
      }
      startCursor = response.next_cursor;
    }
    return results;
  }

  async getPage(token: string, pageId: string): Promise<JsonObject> {
    return this.request(token, `/pages/${encodeURIComponent(pageId)}`);
  }

  async getBlockChildren(
    token: string,
    blockId: string,
  ): Promise<JsonObject[]> {
    const blocks: JsonObject[] = [];
    let startCursor: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const query = new URLSearchParams({ page_size: '100' });
      if (startCursor) query.set('start_cursor', startCursor);
      const response = await this.request<JsonObject>(
        token,
        `/blocks/${encodeURIComponent(blockId)}/children?${query.toString()}`,
      );
      blocks.push(...arrayField(response, 'results'));
      if (response.has_more !== true) {
        break;
      }
      if (typeof response.next_cursor !== 'string') {
        throw notionGatewayError('NOTION_BLOCK_CHILDREN_CURSOR_MISSING');
      }
      if (page === 19) {
        throw notionGatewayError('NOTION_BLOCK_CHILDREN_LIMIT_EXCEEDED');
      }
      startCursor = response.next_cursor;
    }
    return blocks;
  }

  async createPage(
    token: string,
    parentPageId: string,
    title: string,
    children: JsonObject[],
  ): Promise<JsonObject> {
    return this.request(token, '/pages', {
      method: 'POST',
      body: JSON.stringify({
        parent: { page_id: parentPageId },
        properties: {
          title: {
            title: [{ type: 'text', text: { content: title.slice(0, 2000) } }],
          },
        },
        children: children.slice(0, 100),
      }),
    });
  }

  async appendBlockChildren(
    token: string,
    blockId: string,
    children: JsonObject[],
  ): Promise<JsonObject> {
    return this.request(
      token,
      `/blocks/${encodeURIComponent(blockId)}/children`,
      {
        method: 'PATCH',
        body: JSON.stringify({ children: children.slice(0, 100) }),
      },
    );
  }

  async archivePage(token: string, pageId: string) {
    return this.request(token, `/pages/${encodeURIComponent(pageId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ archived: true }),
    });
  }

  private async requestOAuthToken(
    body: Record<string, string>,
  ): Promise<JsonObject> {
    const clientId = this.config.notionOAuthClientId;
    const clientSecret = this.config.notionOAuthClientSecret;
    if (!clientId || !clientSecret) {
      throw new BadRequestException('NOTION_OAUTH_NOT_CONFIGURED');
    }
    const response = await fetch('https://api.notion.com/v1/oauth/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'Notion-Version': this.config.notionApiVersion,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const payload = await readPayload(response);
    if (!response.ok) throw notionGatewayError('NOTION_OAUTH_EXCHANGE_FAILED');
    return payload;
  }

  private async request<T extends JsonObject>(
    token: string,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    await this.waitForApiSlot();
    const response = await fetch(`https://api.notion.com/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': this.config.notionApiVersion,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      signal: AbortSignal.timeout(20_000),
    });
    const payload = await readPayload(response);
    if (!response.ok) {
      throw notionGatewayError(
        typeof payload.code === 'string'
          ? `NOTION_${payload.code.toUpperCase()}`
          : 'NOTION_API_REQUEST_FAILED',
      );
    }
    return payload as T;
  }

  private async waitForApiSlot(): Promise<void> {
    const slot = this.apiRequestQueue.then(async () => {
      const waitMs = Math.max(0, 350 - (Date.now() - this.lastApiRequestAt));
      if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
      this.lastApiRequestAt = Date.now();
    });
    this.apiRequestQueue = slot.catch(() => undefined);
    await slot;
  }
}

async function readPayload(response: Response): Promise<JsonObject> {
  const payload: unknown = await response.json().catch(() => null);
  return isObject(payload) ? payload : {};
}

function mapOAuthToken(payload: JsonObject): NotionOAuthToken {
  const accessToken = stringField(payload, 'access_token');
  const workspaceId = stringField(payload, 'workspace_id');
  if (!accessToken || !workspaceId) {
    throw notionGatewayError('NOTION_OAUTH_RESPONSE_INVALID');
  }
  return {
    accessToken,
    refreshToken: stringField(payload, 'refresh_token'),
    accessTokenExpiresIn: numberField(payload, 'expires_in'),
    workspaceId,
    workspaceName: stringField(payload, 'workspace_name'),
    workspaceIcon: stringField(payload, 'workspace_icon'),
    owner: objectField(payload, 'owner'),
  };
}

export function notionPageTitle(page: JsonObject): string {
  const properties = objectField(page, 'properties');
  for (const value of Object.values(properties)) {
    if (!isObject(value) || value.type !== 'title') continue;
    const title = arrayField(value, 'title')
      .map(
        (item) =>
          stringField(item, 'plain_text') ??
          stringField(objectField(item, 'text'), 'content') ??
          '',
      )
      .join('');
    if (title) return title;
  }
  return stringField(page, 'title') ?? 'Untitled';
}

function notionGatewayError(code: string): BadGatewayException {
  return new BadGatewayException({ code, message: 'Notion request failed.' });
}

function arrayField(value: JsonObject, key: string): JsonObject[] {
  const field = value[key];
  return Array.isArray(field) ? field.filter(isObject) : [];
}

function objectField(value: JsonObject, key: string): JsonObject {
  const field = value[key];
  return isObject(field) ? field : {};
}

function stringField(value: JsonObject, key: string): string | null {
  const field = value[key];
  return typeof field === 'string' && field.length ? field : null;
}

function numberField(value: JsonObject, key: string): number | null {
  const field = value[key];
  return typeof field === 'number' && Number.isFinite(field) ? field : null;
}

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
