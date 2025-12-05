import { EntitySchema } from 'typeorm';

export const LargeTradesEntity = new EntitySchema({
  name: 'large_trades',
  tableName: 'large_trades',
  columns: {
    id: { type: 'bigint', primary: true, generated: true },
    bucket: { type: 'text' },
    pool_id: { type: 'bigint' },
    tx_hash: { type: 'text' },
    signer: { type: 'text', nullable: true },
    value_zig: { type: 'numeric', precision: 38, scale: 8 },
    direction: { type: 'text' },
    created_at: { type: 'timestamptz' },
    inserted_at: { type: 'timestamptz', default: () => 'now()' },
  },
});
