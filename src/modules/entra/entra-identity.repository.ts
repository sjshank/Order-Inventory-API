import { db } from '../../db/client.js';
import { entraIdentities } from '../../db/schema.js';

export type EntraIdentity = typeof entraIdentities.$inferSelect;

// Creates the identity on the first valid request and returns the stored row.
// warehouseId is never written here: administrators assign business attributes, so new users get no business data.
export const findOrCreateEntraIdentity = async (
  tenantId: string,
  objectId: string,
): Promise<EntraIdentity> => {
  // A conflict on (tenant_id, object_id) means the identity already exists, so the insert is a no-op.
  await db
    .insert(entraIdentities)
    .values({ tenantId, objectId })
    .onConflictDoNothing({ target: [entraIdentities.tenantId, entraIdentities.objectId] });

  // An insert that conflicted does not return the existing row, so read it back.
  const identity = await db.query.entraIdentities.findFirst({
    where: (t, { and, eq }) => and(eq(t.tenantId, tenantId), eq(t.objectId, objectId)),
  });
  if (!identity) throw new Error('Entra identity not found after upsert');
  return identity;
};
