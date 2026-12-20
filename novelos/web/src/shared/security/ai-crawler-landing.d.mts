export function isAiCrawlerUserAgent(userAgent?: string): boolean;

export function shouldServeAiCrawlerLanding(request: Request): boolean;

export function createAiCrawlerLandingResponse(method?: string): Response;

export function varyResponseByUserAgent(response: Response): Response;
