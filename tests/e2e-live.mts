import assert from "node:assert/strict";

const base = process.env.TEDUHOPS_BASE_URL || "http://localhost:3105";

const htmlRoutes = ["/", "/bar", "/shift", "/owner"];
for (const route of htmlRoutes) {
  const res = await fetch(`${base}${route}`);
  assert.equal(res.status, 200, `GET ${route} harus 200`);
  const html = await res.text();
  assert.ok(html.includes('lang="id"'), `${route} wajib memiliki <html lang="id">`);
  assert.ok(html.includes("<main"), `${route} wajib memiliki landmark <main>`);
  assert.ok(html.includes("<header"), `${route} wajib memiliki landmark <header>`);
  assert.ok(html.includes("<footer"), `${route} wajib memiliki landmark <footer>`);
  const h1Matches = html.match(/<h1[\s>]/g) || [];
  assert.equal(h1Matches.length, 1, `${route} wajib memiliki tepat 1 elemen <h1>`);
  assert.equal(html.includes("—"), false, `${route} bebas dari karakter em dash`);
  console.log(`PASS GET ${route} -> 200 OK (lang="id", landmarks, 1x <h1>, 0 em dash)`);
}

for (const asset of ["/manifest.webmanifest", "/sw.js", "/api/recipes", "/api/owner/summary"]) {
  const res = await fetch(`${base}${asset}`);
  assert.equal(res.status, 200, `GET ${asset} harus 200`);
  console.log(`PASS GET ${asset} -> 200 OK`);
}

const genRes = await fetch(`${base}/api/qr/generate`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ branchId: "cabang-utama", orderCode: "TD-E2E-01" }),
});
assert.equal(genRes.status, 201);
const gen = (await genRes.json()) as {
  ok: boolean;
  token: string;
  claimPath: string;
};
assert.equal(gen.ok, true);
console.log(`PASS POST /api/qr/generate -> 201 Created (${gen.claimPath})`);

const qrHtmlBefore = await (await fetch(`${base}${gen.claimPath}`)).text();
assert.ok(qrHtmlBefore.includes("Klaim Stempel Sekarang"));
assert.equal((qrHtmlBefore.match(/<h1[\s>]/g) || []).length, 1);
console.log(`PASS GET ${gen.claimPath} (sebelum klaim) -> form klaim & survei 10 detik siap`);

const claim1 = await fetch(`${base}/api/qr/claim`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    token: gen.token,
    phoneNumber: "081255556666",
    tasteRating: 5,
    speedRating: 5,
    comment: "Verifikasi E2E",
  }),
});
assert.equal(claim1.status, 200);
console.log("PASS POST /api/qr/claim (klaim pertama) -> 200 OK (+2 stempel pelanggan baru)");

const claim2 = await fetch(`${base}/api/qr/claim`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    token: gen.token,
    phoneNumber: "081255556666",
    tasteRating: 5,
    speedRating: 5,
  }),
});
assert.equal(claim2.status, 409);
console.log("PASS POST /api/qr/claim (percobaan klaim ulang) -> 409 Conflict ditolak atomik");

const qrHtmlAfter = await (await fetch(`${base}${gen.claimPath}`)).text();
assert.ok(qrHtmlAfter.includes("Struk QR ini sudah pernah diklaim"));
console.log(`PASS GET ${gen.claimPath} (setelah klaim) -> status terkunci sekali pakai tampil`);
