import { claimQrTokenAtomic } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      token?: string;
      phoneNumber?: string;
      tasteRating?: number;
      speedRating?: number;
      comment?: string;
    };

    if (!body.token || !body.phoneNumber) {
      return Response.json(
        { ok: false, message: "Token QR dan nomor WhatsApp wajib diisi." },
        { status: 400 }
      );
    }

    const result = claimQrTokenAtomic({
      token: body.token,
      phoneNumber: body.phoneNumber,
      tasteRating: Number(body.tasteRating ?? 5),
      speedRating: Number(body.speedRating ?? 5),
      comment: body.comment,
    });

    if (!result.ok) {
      const status =
        result.code === "ALREADY_USED"
          ? 409
          : result.code === "EXPIRED"
            ? 410
            : result.code === "NOT_FOUND"
              ? 404
              : 400;
      return Response.json(result, { status });
    }

    return Response.json(result, { status: 200 });
  } catch {
    return Response.json(
      { ok: false, message: "Permintaan klaim QR tidak valid." },
      { status: 400 }
    );
  }
}
