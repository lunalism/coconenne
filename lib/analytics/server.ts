import 'server-only';
import { cache } from 'react';
import { analyticsStatusFrom, readerConfigFrom, trackingConfigFrom } from './policy';
import { fetchVisitorAnalytics, type VisitorRange } from './umami';

/** Tracker settings for the root layout (null = collection off, the default). */
export const trackingConfig = () => trackingConfigFrom(process.env);

/** Configuration status for Studio → 방문 분석 (no secrets). Hobby = 'dashboard' mode: no figures are fetched. */
export const analyticsStatus = () => analyticsStatusFrom(process.env);

/** One Umami read per range per request (summary and 방문 분석 share it). Call only after requireAdmin(). */
export const visitorAnalytics = cache((from: string, to: string, start: string, end: string) =>
  fetchVisitorAnalytics(readerConfigFrom(process.env), { from, to, start, end } satisfies VisitorRange));
