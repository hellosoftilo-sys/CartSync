import { NextResponse } from "next/server";
import { serverFetch } from "../../../../../../lib/serverFetch";
import { getSessionUser } from "../../../../../../services/core/auth.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  const { filename } = await context.params;
  if (
    !filename ||
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\")
  ) {
    return NextResponse.json(
      { success: false, message: "Invalid backup filename" },
      { status: 400 }
    );
  }

  const backendResponse = await serverFetch.get(
    `/system-health/backups/${encodeURIComponent(filename)}/download`
  );

  if (!backendResponse.ok) {
    const contentType = backendResponse.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const errorBody = await backendResponse.text();
      return new NextResponse(errorBody, {
        status: backendResponse.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    return NextResponse.json(
      { success: false, message: "Failed to download backup file" },
      { status: backendResponse.status }
    );
  }

  const headers = new Headers();
  const contentType =
    backendResponse.headers.get("content-type") ?? "application/octet-stream";
  const contentDisposition =
    backendResponse.headers.get("content-disposition") ??
    `attachment; filename="${filename.replace(/"/g, "")}"`;
  const contentLength = backendResponse.headers.get("content-length");

  headers.set("Content-Type", contentType);
  headers.set("Content-Disposition", contentDisposition);
  if (contentLength) {
    headers.set("Content-Length", contentLength);
  }

  return new NextResponse(backendResponse.body, {
    status: 200,
    headers,
  });
}
