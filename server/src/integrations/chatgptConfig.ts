import type { OAuthClientInformationFull } from '@modelcontextprotocol/sdk/shared/auth.js';

export const FLASHCARD_SCOPE = 'flashcards:write';
export const STUDY_SCOPE = 'study:read';
export const OFFLINE_SCOPE = 'offline_access';
export const CHATGPT_CLIENT_ID = 'sumitomo-benkyou-chatgpt';
export const ACCESS_TTL = 60 * 60;
export const REFRESH_TTL = 30 * 24 * 60 * 60;
export const REQUEST_TTL = 10 * 60;
export const CODE_TTL = 5 * 60;
export type ChatgptConfig = { issuer: URL; resource: URL; app: URL; client: OAuthClientInformationFull };

/** Leave the public OAuth server off until an exact callback and credentials are configured. */
export function getChatgptConfig(env: NodeJS.ProcessEnv = process.env): ChatgptConfig | null {
  if (env.CHATGPT_PLUGIN_ENABLED !== 'true') return null;
  try {
    const issuer = new URL(env.CHATGPT_PLUGIN_ISSUER ?? '');
    const app = new URL(env.APP_URL ?? 'https://sumi.sumidev.com');
    const callback = new URL(env.CHATGPT_PLUGIN_REDIRECT_URI ?? '');
    const secret = env.CHATGPT_PLUGIN_CLIENT_SECRET ?? '';
    if ([issuer,app,callback].some(u=>u.protocol !== 'https:' || u.username || u.password || u.hash) || issuer.pathname !== '/' || issuer.search || app.pathname !== '/' || app.search || callback.search || callback.origin !== 'https://chatgpt.com' || !/^\/connector\/oauth\/[A-Za-z0-9_-]+$/.test(callback.pathname) || !/^[a-zA-Z0-9_-]{43,128}$/.test(secret)) return null;
    return {issuer,app,resource:new URL('/mcp',issuer),client:{client_id:CHATGPT_CLIENT_ID,client_secret:secret,redirect_uris:[callback.href],token_endpoint_auth_method:'client_secret_post',grant_types:['authorization_code','refresh_token'],response_types:['code'],client_name:'ChatGPT',scope:`${FLASHCARD_SCOPE} ${STUDY_SCOPE} ${OFFLINE_SCOPE}`}};
  } catch { return null; }
}
