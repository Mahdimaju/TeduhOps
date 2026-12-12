import { createSingleUseQrToken } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      branchId?: string;
      orderCode?: string;
    };
    const branchId = body.branchId || "cabang-utama";
    const qr = createSingleUseQrToken(branchId, body.orderCode);
    return Response.json(
      {
        ok: true,
        token: qr.token,
        claimPath: `/q/${qr.token}`,
        expiresAt: qr.expiresAt,
        orderCode: qr.orderCode,
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : "Gagal membuat token QR.",
      },
      { status: 400 }
    );
  }
}
