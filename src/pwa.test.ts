// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './lib/pwa';

interface FsModule {
  existsSync: (path: URL) => boolean;
  readFileSync: (path: URL, encoding: 'utf8') => string;
}

interface VmModule {
  createContext: (sandbox: Record<string, unknown>) => Record<string, unknown>;
  runInContext: (code: string, context: Record<string, unknown>) => unknown;
}

interface NodeProcessLike {
  getBuiltinModule: <T>(id: string) => T;
}

function getNodeModule<T>(id: string): T {
  const proc = (globalThis as { process?: Partial<NodeProcessLike> }).process;
  if (!proc?.getBuiltinModule) {
    throw new Error(`process.getBuiltinModule unavailable to load ${id}`);
  }
  return proc.getBuiltinModule<T>(id);
}

const fs = getNodeModule<FsModule>('node:fs');
const vm = getNodeModule<VmModule>('node:vm');

const APP_ORIGIN = 'https://app.rendeprato.test';

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

type Listener = (event: unknown) => void;

function projectFile(relativePath: string): URL {
  return new URL(`../${relativePath.replace(/^\//, '')}`, import.meta.url);
}

function readManifest() {
  return JSON.parse(fs.readFileSync(projectFile('public/manifest.webmanifest'), 'utf8')) as {
    name: string;
    short_name: string;
    description: string;
    lang: string;
    display: string;
    orientation: string;
    start_url: string;
    scope: string;
    theme_color: string;
    background_color: string;
    icons: ManifestIcon[];
  };
}

function loadServiceWorker(options?: {
  fetchImpl?: () => Promise<Response>;
  cachedResponse?: Response;
}) {
  const listeners: Record<string, Listener> = {};
  const cache = {
    addAll: vi.fn(async () => undefined),
    put: vi.fn(async () => undefined),
    match: vi.fn(async () => options?.cachedResponse),
  };
  const context = {
    self: {
      addEventListener: (type: string, listener: Listener) => {
        listeners[type] = listener;
      },
      location: { origin: APP_ORIGIN },
      skipWaiting: vi.fn(async () => undefined),
      clients: { claim: vi.fn(async () => undefined) },
    },
    caches: {
      open: vi.fn(async () => cache),
      keys: vi.fn(async () => [] as string[]),
      delete: vi.fn(async () => true),
      match: vi.fn(async () => options?.cachedResponse),
    },
    fetch: vi.fn(options?.fetchImpl ?? (async () => new Response('ok'))),
    URL,
    Response,
    Promise,
    console,
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(projectFile('public/sw.js'), 'utf8'), context);
  return listeners;
}

function dispatchFetch(listeners: Record<string, Listener>, url: string, method = 'GET') {
  const respondWith = vi.fn();
  const waitUntil = vi.fn();
  const request = { url, method, mode: 'same-origin', clone: () => request };
  listeners.fetch?.({ request, respondWith, waitUntil });
  return { respondWith, waitUntil };
}

describe('PWA — manifesto web e ícones instaláveis', () => {
  it('declares an installable standalone pt-BR manifest with brand colors', () => {
    const manifest = readManifest();

    expect(manifest.name).toBe('RendePrato — Cesta Saudável pelo Orçamento Real');
    expect(manifest.short_name).toBe('RendePrato');
    expect(manifest.description.length).toBeGreaterThan(20);
    expect(manifest.lang).toBe('pt-BR');
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.theme_color).toBe('#047857');
    expect(manifest.background_color).toBe('#fafaf9');
  });

  it('ships 192x192, 512x512 and maskable icons that exist in public assets', () => {
    const { icons } = readManifest();

    expect(icons.some((icon) => icon.sizes === '192x192')).toBe(true);
    expect(icons.some((icon) => icon.sizes === '512x512')).toBe(true);
    expect(icons.some((icon) => icon.purpose?.split(' ').includes('maskable'))).toBe(true);

    for (const icon of icons) {
      expect(fs.existsSync(projectFile(`public/${icon.src.replace(/^\//, '')}`))).toBe(true);
    }
  });

  it('links the manifest, iOS touch icon and safe-area viewport in the root document', () => {
    const html = fs.readFileSync(projectFile('index.html'), 'utf8');

    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toMatch(/rel="apple-touch-icon"[^>]*href="\/icons\/apple-touch-icon\.png"/);
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="mobile-web-app-capable" content="yes"');
    expect(fs.existsSync(projectFile('public/icons/apple-touch-icon.png'))).toBe(true);
  });
});

describe('PWA — Service Worker de App Shell', () => {
  it('never intercepts API calls, even on the same origin', () => {
    const listeners = loadServiceWorker();

    expect(
      dispatchFetch(listeners, `${APP_ORIGIN}/api/v1/foods`).respondWith
    ).not.toHaveBeenCalled();
    expect(
      dispatchFetch(listeners, 'http://localhost:8080/api/v1/planner/simulate').respondWith
    ).not.toHaveBeenCalled();
  });

  it('never intercepts non-GET requests', () => {
    const listeners = loadServiceWorker();

    expect(
      dispatchFetch(listeners, `${APP_ORIGIN}/`, 'POST').respondWith
    ).not.toHaveBeenCalled();
  });

  it('serves same-origin static app shell assets and caches updates via waitUntil', async () => {
    const listeners = loadServiceWorker();
    const { respondWith, waitUntil } = dispatchFetch(
      listeners,
      `${APP_ORIGIN}/assets/index.js`
    );

    expect(respondWith).toHaveBeenCalledTimes(1);
    const response = (await respondWith.mock.calls[0][0]) as Response;
    expect(response).toBeInstanceOf(Response);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it('rejects rather than resolving undefined when an uncached static asset fails offline', async () => {
    const listeners = loadServiceWorker({
      fetchImpl: async () => {
        throw new TypeError('Offline');
      },
    });
    const { respondWith } = dispatchFetch(listeners, `${APP_ORIGIN}/assets/missing.js`);

    await expect(respondWith.mock.calls[0][0]).rejects.toThrow('Offline');
  });

  it('registers /sw.js only after the window load event when supported', () => {
    const register = vi.fn(async () => ({}));
    let onLoad: (() => void) | undefined;
    const win = {
      addEventListener: vi.fn((type: string, listener: () => void) => {
        if (type === 'load') onLoad = listener;
      }),
    };

    registerServiceWorker({ serviceWorker: { register } }, win);
    expect(register).not.toHaveBeenCalled();

    onLoad?.();
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it('does nothing in browsers without service worker support', () => {
    const win = { addEventListener: vi.fn() };

    expect(() => registerServiceWorker({}, win)).not.toThrow();
    expect(win.addEventListener).not.toHaveBeenCalled();
  });
});
