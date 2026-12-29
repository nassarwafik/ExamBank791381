// NET4 (docs/enterprise-net4-simulators.md) — small helpers to write the «تتبّع الرزمة» flows of book 791381.
import { FIELD, type NetFlowAsk, type NetFlowConfig, type NetFlowField, type NetFlowTable } from "../../../activities/netFlow";
import type { ContentBlock } from "../../types";

export const fields = (rows: readonly (readonly [string, string])[], changed: readonly string[] = []): NetFlowField[] =>
  rows.map(([name, value]) => (changed.includes(name) ? { name, value, changed: true as const } : { name, value }));

/** The four addresses of a frame that carries an IP packet, with its TTL and any further fields. */
export const packet = (srcMac: string, dstMac: string, srcIp: string, dstIp: string, ttl: number, changed: readonly string[] = [], more: readonly (readonly [string, string])[] = []): NetFlowField[] =>
  fields([[FIELD.srcMac, srcMac], [FIELD.dstMac, dstMac], [FIELD.srcIp, srcIp], [FIELD.dstIp, dstIp], [FIELD.ttl, String(ttl)], ...more], changed);

export const { srcMac, dstMac, srcIp, dstIp, ttl } = FIELD;
/** What a router changes on every hop. */
export const HOP: readonly string[] = [srcMac, dstMac, ttl];
export const BROADCAST = "FF:FF:FF:FF:FF:FF";
export const ask = (question: string, options: string[], answer: number, why: string): NetFlowAsk => ({ question, options, answer, why });
export const table = (title: string, headers: string[], rows: string[][], mark?: number): NetFlowTable => (mark === undefined ? { title, headers, rows } : { title, headers, rows, mark });

export const flow = (id: string, title: string, description: string, fallback: string, config: NetFlowConfig): ContentBlock => ({
  id, type: "simulation", origin: "teacher-enrichment", simulationType: "net-flow", version: 1, title, description,
  capabilities: { fullscreen: true, reset: true, replay: true, animated: true, interactive: true },
  fallback: { text: fallback },
  config: config as unknown as Record<string, unknown>,
});

export const subnetLab = (id: string, title: string, description: string, fallback: string, config: { ip: string; prefix: number; prefixes: number[]; wildcard?: false }): ContentBlock => ({
  id, type: "simulation", origin: "teacher-enrichment", simulationType: "subnet-lab", version: 1, title, description,
  capabilities: { fullscreen: true, reset: true, interactive: true },
  fallback: { text: fallback },
  config,
});
