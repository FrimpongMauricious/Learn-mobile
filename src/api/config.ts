import Constants from 'expo-constants';

/**
 * API base URLs, chosen by EXPO_PUBLIC_API_MODE:
 *
 * - "remote" (default): always EXPO_PUBLIC_BACKEND_URL and EXPO_PUBLIC_PARSER_URL (the deployed
 *   servers). The LAN auto-detect is never used.
 * - "local": in development (__DEV__), the dev machine's LAN address is taken from the Expo dev
 *   server's hostUri (e.g. "192.168.1.23:8081"), so the URLs follow the machine when the network
 *   changes. If hostUri is missing or isn't a LAN address (e.g. a *.exp.direct tunnel), the
 *   EXPO_PUBLIC_* values are used. Production builds use only the EXPO_PUBLIC_* values.
 */

type ApiMode = 'remote' | 'local';

/** Anything other than "local" (including unset) means remote. */
export const API_MODE: ApiMode =
  process.env.EXPO_PUBLIC_API_MODE?.trim().toLowerCase() === 'local' ? 'local' : 'remote';

type ServiceName = 'backend' | 'parser';

const DEV_PORTS: Record<ServiceName, number> = {
  backend: 8080,
  parser: 8000,
};

// Read with static property access: Expo only inlines EXPO_PUBLIC_* vars written this way.
const ENV_URLS: Record<ServiceName, string | undefined> = {
  backend: process.env.EXPO_PUBLIC_BACKEND_URL,
  parser: process.env.EXPO_PUBLIC_PARSER_URL,
};

const ENV_VAR_NAMES: Record<ServiceName, string> = {
  backend: 'EXPO_PUBLIC_BACKEND_URL',
  parser: 'EXPO_PUBLIC_PARSER_URL',
};

// 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
const PRIVATE_IPV4 =
  /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})$/;
// Single-label names ("my-pc") and mDNS / home-router names ("my-pc.local", "my-pc.lan").
const LAN_HOSTNAME = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.(?:local|lan))?$/i;

function isLanHost(host: string): boolean {
  if (PRIVATE_IPV4.test(host)) {
    return host.split('.').every((part) => Number(part) <= 255);
  }
  // localhost would point at the phone itself, so it never counts as the dev machine.
  return host.toLowerCase() !== 'localhost' && LAN_HOSTNAME.test(host);
}

/** The dev machine's LAN host from Expo's hostUri, without the port; null if unusable. */
function detectDevHost(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) {
    return null;
  }
  const authority = hostUri.split('/')[0];
  const host = authority.replace(/:\d+$/, '');
  return isLanHost(host) ? host : null;
}

const devHost = __DEV__ && API_MODE === 'local' ? detectDevHost() : null;

function resolveBaseUrl(service: ServiceName): string | null {
  if (devHost) {
    return `http://${devHost}:${DEV_PORTS[service]}`;
  }
  return ENV_URLS[service]?.trim().replace(/\/+$/, '') || null;
}

const resolvedUrls: Record<ServiceName, string | null> = {
  backend: resolveBaseUrl('backend'),
  parser: resolveBaseUrl('parser'),
};

if (__DEV__) {
  console.log(
    `[api] mode=${API_MODE} backend=${resolvedUrls.backend ?? '<missing>'} parser=${resolvedUrls.parser ?? '<missing>'}`
  );
}

/** Base URL for a service. Throws at startup if none can be determined. */
export function getBaseUrl(service: ServiceName): string {
  const url = resolvedUrls[service];
  if (url) {
    return url;
  }
  const envVar = ENV_VAR_NAMES[service];
  const example = `http://192.168.1.23:${DEV_PORTS[service]}`;
  if (API_MODE === 'remote') {
    throw new Error(
      `Missing ${envVar}. EXPO_PUBLIC_API_MODE is remote (the default), so it must be set in .env ` +
        `to the deployed server's URL — see .env.example.`
    );
  }
  if (__DEV__) {
    throw new Error(
      `Couldn't detect your dev machine's LAN IP from Expo (hostUri=` +
        `${Constants.expoConfig?.hostUri ?? 'missing'}), and ${envVar} is not set. ` +
        `In tunnel mode, copy .env.example to .env and set ${envVar}, e.g. ${example} — see README.md.`
    );
  }
  throw new Error(
    `Missing ${envVar}. Copy .env.example to .env and set it to the server's URL, ` +
      `e.g. ${example} — see README.md.`
  );
}
