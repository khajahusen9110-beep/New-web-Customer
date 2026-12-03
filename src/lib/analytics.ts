// Phase 1 analytics: lightweight, fire-and-forget session + page-view tracking for the
// Super Admin "Live Activity"/"Overview" dashboard. Never blocks or throws into the caller —
// every Supabase call here is wrapped so a slow/failed insert can't affect navigation, cart,
// or checkout. No PII beyond the authenticated user id (when logged in) is ever sent.
import { supabase } from './supabase';
import { useSession } from '../store/session';

const SESSION_KEY = 'sndmart_analytics_session_id';
/** Holds the session id once its row is in the database, so a page reload does not insert it again. */
const SESSION_SAVED_KEY = 'sndmart_analytics_session_saved';
// Server load: heartbeat every 3 min (was 1 min), a page view refreshes "last seen" at most once
// a minute, and small events are sent together in one request.
const HEARTBEAT_MS = 180_000;
const TOUCH_MIN_GAP_MS = 60_000;
const FLUSH_AFTER_MS = 20_000;
const FLUSH_AT_COUNT = 15;
/** Events that matter for money / funnel numbers go out at once (with anything queued before them). */
const SEND_NOW = new Set([
  'order_placed',
  'payment_failed',
  'payment_method_selected',
  'checkout_started',
  'registration_success',
  'login_success',
  'app_error',
]);
let lastTouchAt = 0;
type EventRow = {
  session_id: string;
  user_id: string | null;
  event_name: string;
  page: string | null;
  metadata: Record<string, unknown> | null;
};
let queue: EventRow[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushEvents(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!queue.length) return;
  const batch = queue;
  queue = [];
  // Events point at their session row: send them only once it exists (they were rejected with
  // HTTP 409 when sent while the session insert was still running or after it failed).
  void ensureSession()
    .then((ok) => {
      if (!ok) return; // dropped quietly: analytics must never retry in a loop
      return supabase
        .from('analytics_events')
        .insert(batch.length === 1 ? batch[0] : batch)
        .then(undefined, () => {});
    })
    .catch(() => {});
}

function queueEvent(row: EventRow): void {
  queue.push(row);
  if (SEND_NOW.has(row.event_name) || queue.length >= FLUSH_AT_COUNT) {
    flushEvents();
  } else if (!flushTimer) {
    flushTimer = setTimeout(flushEvents, FLUSH_AFTER_MS);
  }
}

let sessionId: string | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let sessionStarted = false;

function genId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) {
      sessionId = existing;
      return existing;
    }
  } catch {
    /* sessionStorage unavailable (private mode, SSR) — fall back to in-memory only */
  }
  const id = genId();
  sessionId = id;
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    /* ignore */
  }
  return id;
}

/** Small, pragmatic UA parse — not a full device-detection library. */
function parseDevice(): { deviceType: string; browser: string | null; os: string | null } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const deviceType = /Mobi|Android/i.test(ua) ? 'mobile' : /Tablet|iPad/i.test(ua) ? 'tablet' : 'desktop';
  let browser: string | null = null;
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  let os: string | null = null;
  if (/Windows/.test(ua)) os = 'Windows';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/.test(ua)) os = 'iOS';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  return { deviceType, browser, os };
}

function trafficSource(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source');
    if (utmSource) return utmSource;
    const ref = document.referrer;
    if (!ref) return 'direct';
    const host = new URL(ref).hostname;
    if (host === window.location.hostname) return null; // internal navigation, not a new source
    return host;
  } catch {
    return null;
  }
}

let sessionSaved = false;
let sessionInsert: Promise<boolean> | null = null;

function sessionAlreadySaved(id: string): boolean {
  if (sessionSaved) return true;
  try {
    sessionSaved = sessionStorage.getItem(SESSION_SAVED_KEY) === id;
  } catch {
    /* ignore */
  }
  return sessionSaved;
}

/**
 * Makes sure this tab's session row exists: inserted once, never again after a page reload
 * (that used to fail with a duplicate key, HTTP 409). A failed insert is tried again before the
 * next send; a duplicate id means the row is already there.
 *
 * A plain insert, not .upsert(): with RLS SELECT restricted to admins, anon/authenticated
 * callers can't satisfy the ON CONFLICT check an upsert needs.
 */
function ensureSession(): Promise<boolean> {
  const id = getSessionId();
  if (sessionAlreadySaved(id)) return Promise.resolve(true);
  if (sessionInsert) return sessionInsert;
  const { deviceType, browser, os } = parseDevice();
  const userId = useSession.getState().userId;
  sessionInsert = Promise.resolve(
    supabase
      .from('analytics_sessions')
      .insert({
        id,
        user_id: userId,
        is_authenticated: Boolean(userId),
        platform: 'web',
        device_type: deviceType,
        browser,
        os,
        entry_page: window.location.pathname,
        traffic_source: trafficSource(),
        last_seen_at: new Date().toISOString(),
      })
      .then(
        ({ error }) => !error || error.code === '23505',
        () => false
      )
  ).then((ok) => {
    sessionInsert = null;
    if (ok) {
      sessionSaved = true;
      lastTouchAt = Date.now();
      try {
        sessionStorage.setItem(SESSION_SAVED_KEY, id);
      } catch {
        /* ignore */
      }
    }
    return ok;
  });
  return sessionInsert;
}

/** Call once near app bootstrap. Safe to call more than once — only initializes a session once. */
// Resolves once the session row insert has settled (success or failure).
let sessionReady: Promise<void> = Promise.resolve();

export function initAnalyticsSession(): Promise<void> {
  if (sessionStarted) return sessionReady;
  sessionStarted = true;
  sessionReady = ensureSession().then(
    () => undefined,
    () => undefined
  );

  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    sendHeartbeat();
  }, HEARTBEAT_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sendHeartbeat();
    else flushEvents(); // tab hidden / closing: send what is queued
  });
  window.addEventListener('pagehide', flushEvents);

  return sessionReady;
}

function sendHeartbeat(): void {
  if (!sessionId || !sessionSaved) return;
  const now = Date.now();
  if (now - lastTouchAt < TOUCH_MIN_GAP_MS) return;
  lastTouchAt = now;
  supabase
    .from('analytics_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', sessionId)
    .then(undefined, () => {});
}

/** Call on every route change. */
export function trackPageView(page: string): void {
  const id = getSessionId();
  const userId = useSession.getState().userId;
  queueEvent({ session_id: id, user_id: userId ?? null, event_name: 'page_view', page, metadata: null });
  // A page view is also a sign of life — refresh last_seen_at without waiting for the next
  // heartbeat tick, so "Live Active Users" reacts promptly to real navigation.
  sendHeartbeat();
}

/**
 * Generic event tracker (Phase 2: product_view, add_to_cart, category_select, search,
 * checkout_started, payment_method_selected, order_placed, login_success,
 * registration_success, ...). Fire-and-forget like trackPageView — never await this in a
 * caller's critical path (cart/checkout/order placement must never wait on analytics).
 */
export function trackEvent(eventName: string, metadata?: Record<string, unknown>, page?: string): void {
  try {
    const id = getSessionId();
    const userId = useSession.getState().userId;
    queueEvent({
      session_id: id,
      user_id: userId ?? null,
      event_name: eventName,
      page: page ?? (typeof window !== 'undefined' ? window.location.pathname : null),
      metadata: metadata ?? null,
    });
  } catch {
    /* tracking must never throw into the caller */
  }
}
