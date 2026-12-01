import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const backup = "C:\\MOMENTUM_BACKUPS\\username_owner_auth_20261125_123746";
const files = ["src\\auth\\invitation.service.ts", "src\\index.ts"];

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

for (const relative of files) {
  const current = path.join(root, relative);
  const backupFile = path.join(backup, path.basename(relative));

  if (!fs.existsSync(current) || !fs.existsSync(backupFile)) {
    throw new Error(`Missing current file or approved backup: ${relative}`);
  }

  if (sha256(current) !== sha256(backupFile)) {
    throw new Error(`Safety stop: ${relative} differs from the approved pre-change backup. No files were changed.`);
  }
}

let contents = {};

for (const relative of files) {
  const file = path.join(root, relative);
  const raw = fs.readFileSync(file, "utf8");

  contents[relative] = {
    text: raw.replace(/\r\n/g, "\n"),
    newline: raw.includes("\r\n") ? "\r\n" : "\n"
  };
}

const replacements = [
{
  file: "src/auth/invitation.service.ts",
  old: `export interface CreatedInvitation {
  userId: string;
  code: string;
  expiresAt: string;
}`,
  new: `export interface CreatedInvitation {
  userId: string;
  username: string;
  code: string;
  expiresAt: string;
}`,
  label: "CreatedInvitation interface",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `export async function createUserInvitation(
  name: string,
  role: UserRole,
  createdBy: string,
): Promise<CreatedInvitation> {`,
  new: `export async function createUserInvitation(
  name: string,
  role: UserRole,
  createdBy: string,
  username?: string,
): Promise<CreatedInvitation> {`,
  label: "createUserInvitation signature",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `    const user = await createUser(normalizedName, role, false, client);`,
  new: `    const user = await createUser(normalizedName, role, false, client, username);`,
  label: "global invitation createUser call",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `export async function createOrganizationInvitation(
  name: string,
  organizationId: string,
  role: OrganizationRole,
  createdBy: string,
): Promise<CreatedInvitation> {`,
  new: `export async function createOrganizationInvitation(
  name: string,
  organizationId: string,
  role: OrganizationRole,
  createdBy: string,
  username?: string,
): Promise<CreatedInvitation> {`,
  label: "createOrganizationInvitation signature",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `    const creator = await client.query(
      \`
        SELECT om.user_id
        FROM organization_members om
        JOIN users u ON u.id = om.user_id
        WHERE om.organization_id = $1
          AND om.user_id = $2
          AND om.role = 'admin'
          AND om.active = TRUE
          AND u.active = TRUE
        FOR UPDATE OF om
      \`,
      [organizationId, createdBy],
    );

    if (creator.rowCount !== 1) {
      throw new Error("Active organization admin access required");
    }`,
  new: `    const owner = await client.query(
      \`
        SELECT id
        FROM users
        WHERE id = $1
          AND role = 'owner'
          AND active = TRUE
        FOR UPDATE
      \`,
      [createdBy],
    );

    if (owner.rowCount !== 1) {
      const creator = await client.query(
        \`
          SELECT om.user_id
          FROM organization_members om
          JOIN users u ON u.id = om.user_id
          WHERE om.organization_id = $1
            AND om.user_id = $2
            AND om.role = 'admin'
            AND om.active = TRUE
            AND u.active = TRUE
          FOR UPDATE OF om
        \`,
        [organizationId, createdBy],
      );

      if (creator.rowCount !== 1) {
        throw new Error("Active organization admin access required");
      }
    }`,
  label: "organization invitation authorization",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `    const user = await createUser(
      normalizedName,
      "operator",
      false,
      client,
    );`,
  new: `    const user = await createUser(
      normalizedName,
      "operator",
      false,
      client,
      username,
    );`,
  label: "organization operator createUser call",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `export async function createOrganizationWithFirstAdminInvitation(
  organizationName: string,
  firstAdminName: string,
  createdBy: string,
): Promise<{`,
  new: `export async function createOrganizationWithFirstAdminInvitation(
  organizationName: string,
  firstAdminName: string,
  createdBy: string,
  firstAdminUsername?: string,
): Promise<{`,
  label: "first organization admin invitation signature",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `    const user = await createUser(
      normalizedAdminName,
      "operator",
      false,
      client,
    );`,
  new: `    const user = await createUser(
      normalizedAdminName,
      "operator",
      false,
      client,
      firstAdminUsername,
    );`,
  label: "first organization admin createUser call",
  count: 1
},
{
  file: "src/auth/invitation.service.ts",
  old: `    return {
      userId: user.id,
      code: invitation.code,
      expiresAt: invitation.expiresAt.toISOString(),
    };`,
  new: `    return {
      userId: user.id,
      username: user.username,
      code: invitation.code,
      expiresAt: invitation.expiresAt.toISOString(),
    };`,
  label: "all invitation return objects",
  count: 2
},
{
  file: "src/index.ts",
  old: `      let body: {
        name?: string;
        firstAdminName?: string;
      };`,
  new: `      let body: {
        name?: string;
        firstAdminName?: string;
        firstAdminUsername?: unknown;
      };`,
  label: "organization creation body type",
  count: 1
},
{
  file: "src/index.ts",
  old: `      const name = body.name?.trim();
      const firstAdminName = body.firstAdminName?.trim();`,
  new: `      const name = body.name?.trim();
      const firstAdminName = body.firstAdminName?.trim();
      const firstAdminUsername = typeof body.firstAdminUsername === "string"
        ? body.firstAdminUsername.trim()
        : undefined;`,
  label: "organization creation body values",
  count: 1
},
{
  file: "src/index.ts",
  old: `        !firstAdminName ||
        firstAdminName.length > 255`,
  new: `        !firstAdminName ||
        firstAdminName.length > 255 ||
        (body.firstAdminUsername !== undefined &&
          (typeof body.firstAdminUsername !== "string" ||
            !firstAdminUsername || firstAdminUsername.length > 32))`,
  label: "organization creation validation",
  count: 1
},
{
  file: "src/index.ts",
  old: `            firstAdminName,
            session.userId,`,
  new: `            firstAdminName,
            session.userId,
            firstAdminUsername,`,
  label: "organization creation service arguments",
  count: 1
},
{
  file: "src/index.ts",
  old: `          userId: result.userId,
          invitationCode: result.code,`,
  new: `          userId: result.userId,
          username: result.username,
          invitationCode: result.code,`,
  label: "organization creation response",
  count: 1
},
{
  file: "src/index.ts",
  old: `        } else if (message === "Organization name must be between 1 and 255 characters" || message === "User name must be between 1 and 255 characters") {
          sendJson(response, 400, { error: message });
        } else {
          throw error;`,
  new: `        } else if (message === "Organization name must be between 1 and 255 characters" || message === "User name must be between 1 and 255 characters" || message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {
          throw error;`,
  label: "organization creation error mapping",
  count: 1
},
{
  file: "src/index.ts",
  old: `      let body: { name?: unknown; role?: unknown };`,
  new: `      let body: { name?: unknown; role?: unknown; username?: unknown };`,
  label: "organization operator invitation body type",
  count: 1
},
{
  file: "src/index.ts",
  old: `      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 255) {
        sendJson(response, 400, { error: "Valid name is required" });
        return;
      }`,
  new: `      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 255) {
        sendJson(response, 400, { error: "Valid name is required" });
        return;
      }
      if (body.username !== undefined &&
          (typeof body.username !== "string" || !body.username.trim() || body.username.trim().length > 32)) {
        sendJson(response, 400, { error: "Valid username is required" });
        return;
      }`,
  label: "organization operator invitation username validation",
  count: 1
},
{
  file: "src/index.ts",
  old: `          "operator",
          session.userId,
        );`,
  new: `          "operator",
          session.userId,
          typeof body.username === "string" ? body.username.trim() : undefined,
        );`,
  label: "organization operator invitation service arguments",
  count: 1
},
{
  file: "src/index.ts",
  old: `          userId: invitation.userId,
          invitationCode: invitation.code,`,
  new: `          userId: invitation.userId,
          username: invitation.username,
          invitationCode: invitation.code,`,
  label: "organization operator invitation response",
  count: 1
},
{
  file: "src/index.ts",
  old: `        } else if (message === "Only operator invitations are allowed") {
          sendJson(response, 403, { error: message });
        } else {`,
  new: `        } else if (message === "Only operator invitations are allowed") {
          sendJson(response, 403, { error: message });
        } else if (message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {`,
  label: "organization operator invitation error mapping",
  count: 1
},
{
  file: "src/index.ts",
  old: `      let body: {
        name?: string;
        role?: "admin" | "operator";
      };`,
  new: `      let body: {
        name?: string;
        role?: "admin" | "operator";
        username?: unknown;
      };`,
  label: "global invitation body type",
  count: 1
},
{
  file: "src/index.ts",
  old: `      const name = body.name?.trim();

      if (!name || name.length > 255 || !body.role) {`,
  new: `      const name = body.name?.trim();
      const username = typeof body.username === "string" ? body.username.trim() : undefined;

      if (!name || name.length > 255 || !body.role ||
          (body.username !== undefined &&
            (typeof body.username !== "string" || !username || username.length > 32))) {`,
  label: "global invitation body values and validation",
  count: 1
},
{
  file: "src/index.ts",
  old: `      const invitation = await createUserInvitation(
        name,
        body.role,
        session.userId,
      );

      // Return the code only at creation time.
      // Deliver it securely to the intended recipient.
      sendJson(response, 201, {
        userId: invitation.userId,
        invitationCode: invitation.code,
        expiresAt: invitation.expiresAt,
      });
      return;`,
  new: `      try {
        const invitation = await createUserInvitation(
          name,
          body.role,
          session.userId,
          username,
        );

        // Return the code only at creation time.
        // Deliver it securely to the intended recipient.
        sendJson(response, 201, {
          userId: invitation.userId,
          username: invitation.username,
          invitationCode: invitation.code,
          expiresAt: invitation.expiresAt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Internal server error";
        if (message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {
          throw error;
        }
      }
      return;`,
  label: "global invitation create and response",
  count: 1
}
];

for (const op of replacements) {
  const key = files.find((relative) => relative.replace(/\\/g, "/") === op.file);
  let text = contents[key].text;
  const occurrences = text.split(op.old).length - 1;

  if (occurrences !== op.count) {
    throw new Error(
      `Safety stop: ${op.label}: expected ${op.count} match(es), found ${occurrences}. No files were changed.`
    );
  }

  text = text.split(op.old).join(op.new);
  contents[key].text = text;
}

// Stage both completed files before replacing either source file.
const staged = [];

try {
  for (const relative of files) {
    const file = path.join(root, relative);
    const temp = `${file}.username-stage1b.tmp`;

    fs.writeFileSync(
      temp,
      contents[relative].text.replace(/\n/g, contents[relative].newline),
      "utf8"
    );

    staged.push({ file, temp });
  }

  for (const item of staged) {
    fs.renameSync(item.temp, item.file);
  }
} catch (error) {
  for (const item of staged) {
    try {
      if (fs.existsSync(item.temp)) fs.unlinkSync(item.temp);
    } catch {}
  }

  throw error;
}

console.log("UPDATED: src\\auth\\invitation.service.ts");
console.log("UPDATED: src\\index.ts");
console.log("STAGE 1B COMPLETE: invitation usernames and Platform Owner operator invitations");