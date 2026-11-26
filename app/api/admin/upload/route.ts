import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { isAdmin } from "@/lib/admin/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Issues short-lived presigned upload URLs for blog cover images (admin only).
 *
 * Vercel connects Blob stores via OIDC: the project gets BLOB_STORE_ID and
 * BLOB_WEBHOOK_PUBLIC_KEY (no BLOB_READ_WRITE_TOKEN), and issueSignedToken
 * authenticates with the function's OIDC token. The older handleUpload flow
 * needs a read-write token, so it doesn't work with such stores.
 */
export async function POST(request: Request): Promise<Response> {
  const body = (await request.json()) as HandleUploadPresignedBody;
  try {
    const result = await handleUploadPresigned({
      body,
      request,
      getSignedToken: async (pathname) => {
        if (!(await isAdmin())) throw new Error("Yetkisiz istek.");
        if (!/^blog\/[^/]+$/.test(pathname)) throw new Error("Geçersiz dosya yolu.");
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          validUntil: Date.now() + 10 * 60 * 1000,
        });
        return {
          token,
          urlOptions: {
            allowedContentTypes: ALLOWED_CONTENT_TYPES,
            maximumSizeInBytes: MAX_BYTES,
            addRandomSuffix: true,
          },
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    const message = (error as Error).message;
    if (message !== "Yetkisiz istek.") console.error("[admin/upload]", error);
    return Response.json({ error: message }, { status: 400 });
  }
}
