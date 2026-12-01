import { db } from "../db/database.js";

export type PhoneSource =
  | "manual"
  | "whatsapp_incoming"
  | "import";

export interface PhoneDuplicateCheck {
  duplicate: boolean;
}

export function normalizePhone(phone: string): string {
  let normalized = phone.replace(/\D/g, "");

  if (normalized.startsWith("00")) {
    normalized = normalized.slice(2);
  }

  return normalized;
}

export async function checkGlobalPhoneDuplicate(
  phone: string,
): Promise<PhoneDuplicateCheck> {
  const phoneNormalized = normalizePhone(phone);

  if (
    phoneNormalized.length < 7 ||
    phoneNormalized.length > 15
  ) {
    throw new Error("Invalid phone number");
  }

  const result = await db.query(
    `
      SELECT EXISTS (
        SELECT 1
        FROM global_phone_registry
        WHERE phone_normalized = $1
      ) AS duplicate
    `,
    [phoneNormalized],
  );

  return {
    duplicate: result.rows[0].duplicate as boolean,
  };
}

export async function registerGlobalPhone(
  phone: string,
  userId: string,
  organizationId: string,
  source: PhoneSource = "manual",
): Promise<PhoneDuplicateCheck> {
  const phoneNormalized = normalizePhone(phone);

  if (phoneNormalized.length < 7 || phoneNormalized.length > 15) {
    throw new Error("Invalid phone number");
  }

  const result = await db.query(
    `
      WITH access AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM organization_members m
          JOIN organizations o
            ON o.id = m.organization_id
           AND o.active = TRUE
          JOIN users u
            ON u.id = m.user_id
           AND u.active = TRUE
          WHERE m.organization_id = $3
            AND m.user_id = $2
            AND m.active = TRUE
        ) AS allowed
      ), inserted AS (
        INSERT INTO global_phone_registry (
          phone_normalized,
          first_seen_by_user_id,
          first_seen_organization_id,
          source
        )
        SELECT $1, $2, $3, $4
        FROM access
        WHERE allowed = TRUE
        ON CONFLICT (phone_normalized) DO NOTHING
        RETURNING id
      )
      SELECT access.allowed, inserted.id AS "insertedId"
      FROM access
      LEFT JOIN inserted ON TRUE
    `,
    [phoneNormalized, userId, organizationId, source],
  );

  if (result.rows[0]?.allowed !== true) {
    throw new Error("Organization access denied");
  }

  return { duplicate: result.rows[0].insertedId === null };
}