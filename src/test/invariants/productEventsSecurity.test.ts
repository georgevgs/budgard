import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  'supabase/migrations/20260913165741_add_product_events.sql',
  'utf8',
);
const service = readFileSync('src/common/api/productEventService.ts', 'utf8');
const vocabularyMigration = readFileSync(
  'supabase/migrations/20261129200000_drop_dead_objects.sql',
  'utf8',
);

describe('product event privacy boundary', () => {
  it('cannot accept free-form or financial payload fields', () => {
    const tableDefinition = migration.slice(
      migration.indexOf('CREATE TABLE public.product_events'),
      migration.indexOf('CREATE INDEX product_events_user_occurred_idx'),
    );

    expect(tableDefinition).not.toMatch(
      /metadata|properties|amount|description/i,
    );
    expect(migration).toContain("load_kind IN ('cold', 'cached')");
    expect(migration).toContain('event_name IN (');
  });

  it('keeps the client vocabulary in lock-step with the database check', () => {
    const sqlNames = Array.from(
      vocabularyMigration
        .slice(
          vocabularyMigration.indexOf('event_name IN ('),
          vocabularyMigration.indexOf(
            '  ));',
            vocabularyMigration.indexOf('event_name IN ('),
          ),
        )
        .matchAll(/'([^']+)'/g),
      (match) => match[1],
    );
    const clientNames = Array.from(
      service
        .slice(
          service.indexOf('export type ProductEventName'),
          service.indexOf('export type ProductEventInput'),
        )
        .matchAll(/'([^']+)'/g),
      (match) => match[1],
    );

    expect(sqlNames).toEqual(expect.arrayContaining(clientNames));
  });
});
