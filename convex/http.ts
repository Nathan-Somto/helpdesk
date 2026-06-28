import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

// Convex injects process.env at runtime; declare for TypeScript
declare const process: { env: Record<string, string | undefined> };

const http = httpRouter();

async function verifyClerkWebhook(
  body: string,
  svixId: string,
  svixTimestamp: string,
  svixSignature: string,
  secret: string
): Promise<boolean> {
  const cleanSecret = secret.replace(/^whsec_/, "");
  const secretBytes = Uint8Array.from(atob(cleanSecret), (c) =>
    c.charCodeAt(0)
  );

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedContent = `${svixId}.${svixTimestamp}.${body}`;
  const msgBytes = new TextEncoder().encode(signedContent);

  const signatures = svixSignature
    .split(" ")
    .filter((s) => s.startsWith("v1,"));

  for (const sig of signatures) {
    const sigBytes = Uint8Array.from(atob(sig.slice(3)), (c) =>
      c.charCodeAt(0)
    );
    const valid = await crypto.subtle.verify("HMAC", key, sigBytes, msgBytes);
    if (valid) return true;
  }

  return false;
}

http.route({
  path: "/clerk/webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const webhookSecret = process.env.CLERK_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return new Response("Webhook secret not configured", { status: 500 });
    }

    const svixId = req.headers.get("svix-id");
    const svixTimestamp = req.headers.get("svix-timestamp");
    const svixSignature = req.headers.get("svix-signature");

    if (!svixId || !svixTimestamp || !svixSignature) {
      return new Response("Missing svix headers", { status: 400 });
    }

    const body = await req.text();

    const isValid = await verifyClerkWebhook(
      body,
      svixId,
      svixTimestamp,
      svixSignature,
      webhookSecret
    );
    if (!isValid) {
      return new Response("Invalid webhook signature", { status: 400 });
    }

    const event = JSON.parse(body) as {
      type: string;
      data: Record<string, unknown>;
    };
    const { type, data } = event;

    if (type === "organization.created") {
      const org = data as { id: string; name: string; slug: string };
      await ctx.runMutation(internal.workspaces.provisionWorkspace, {
        clerkOrgId: org.id,
        name: org.name,
        slug: org.slug ?? org.id,
        plan: "free",
      });
    }

    if (
      type === "organizationMembership.created" ||
      type === "organizationMembership.updated"
    ) {
      const membership = data as {
        organization: { id: string };
        public_user_data: { user_id: string };
        role: string;
      };
      await ctx.runMutation(internal.workspaces.upsertMember, {
        clerkOrgId: membership.organization.id,
        clerkUserId: membership.public_user_data.user_id,
        role: membership.role === "org:admin" ? "admin" : "member",
      });
    }

    if (type === "organizationMembership.deleted") {
      const membership = data as {
        organization: { id: string };
        public_user_data: { user_id: string };
      };
      await ctx.runMutation(internal.workspaces.removeMember, {
        clerkOrgId: membership.organization.id,
        clerkUserId: membership.public_user_data.user_id,
      });
    }

    return new Response(null, { status: 200 });
  }),
});

export default http;
