import { randomUUID } from 'node:crypto';
import { z } from 'zod';

interface Schema {
  example?: unknown;
  const?: unknown;
  enum?: unknown[];
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  type?: string;
  format?: string;
  minLength?: number;
  minimum?: number;
  exclusiveMinimum?: number;
  minItems?: number;
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
}

function build(s: Schema): unknown {
  if (s.example !== undefined) return s.example;
  if (s.const !== undefined) return s.const;
  if (s.enum) return s.enum[0];
  const union = s.anyOf ?? s.oneOf;
  if (union) return build(union.find((u) => u.type !== 'null') ?? union[0]!);
  if (s.allOf) return build(s.allOf[0]!);
  switch (s.type) {
    case 'object':
      return Object.fromEntries((s.required ?? []).map((k) => [k, build(s.properties?.[k] ?? {})]));
    case 'array':
      return Array.from({ length: s.minItems ?? 0 }, () => build(s.items ?? {}));
    case 'integer':
    case 'number':
      return s.minimum !== undefined && s.minimum > -1e12 ? Math.max(s.minimum, 1) : (s.exclusiveMinimum ?? 0) + 1;
    case 'boolean':
      return true;
    case 'null':
      return null;
    default:
      if (s.format === 'uuid') return randomUUID();
      if (s.format === 'date-time') return '2030-01-01T10:00:00Z';
      if (s.format === 'date') return '2030-01-01';
      if (s.format === 'email') return 'ornek@example.com';
      return 'x'.repeat(Math.max(s.minLength ?? 1, 1));
  }
}

/** Şemayı geçen en küçük örnek. Refine/regex içeren şemalar `.meta({ example })` vermeli. */
export function sample(schema: unknown): unknown {
  return build(z.toJSONSchema(schema as z.ZodType, { io: 'input', unrepresentable: 'any' }) as Schema);
}
