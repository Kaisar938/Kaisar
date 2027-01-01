const { BOT_TOKEN, ADMIN_ID, WEBHOOK_SECRET, KV_REST_API_URL, KV_REST_API_TOKEN } = process.env;
const DEF = { rate: 140, rate_coret: 150, maintenance: false, promos: {} };

async function kv(cmd) {
  const r = await fetch(KV_REST_API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_REST_API_TOKEN}` },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("Database error " + r.status);
  return (await r.json()).result;
}
const load = async () => ({ ...DEF, ...JSON.parse((await kv(["GET", "config"])) || "{}") });
const save = (c) => kv(["SET", "config", JSON.stringify(c)]);
const send = (chat_id, text) =>
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id, text }),
  });

async function command(text) {
  const [cmd, a, b] = text.trim().split(/\s+/);
  const c = await load();
  const n = Number(a);
  const okRate = Number.isInteger(n) && n > 0 && n < 100000;
  if (cmd === "/setharga" && okRate) c.rate = n;
  else if (cmd === "/setgp" && okRate) c.rate_gp = n;
  else if (cmd === "/setgig" && okRate) c.rate_gig = n;
  else if (cmd === "/setcoret" && okRate) c.rate_coret = n;
  else if (cmd === "/maintenance" && (a === "on" || a === "off")) c.maintenance = a === "on";
  else if (cmd === "/promo" && a && Number(b) > 0 && Number(b) <= 90) c.promos[a.toUpperCase()] = { persen: Number(b) };
  else if (cmd === "/hapuspromo" && a) delete c.promos[a.toUpperCase()];
  else if (cmd !== "/cek")
    return "Perintah:\n/cek\n/setharga 140 (per 1 Robux)\n/setgp 130 (gamepass 5 hari)\n/setgig 130 (gift in gamepass)\n/setcoret 150\n/maintenance on|off\n/promo KODE 5\n/hapuspromo KODE";
  if (cmd !== "/cek") await save(c);
  const promos = Object.entries(c.promos).map(([k, v]) => `${k} (${v.persen}%)`).join(", ") || "-";
  return `Harga: Rp ${c.rate}/Robux (100 = Rp ${c.rate * 100})\nGamepass: Rp ${c.rate_gp || c.rate}\nGIG: Rp ${c.rate_gig || c.rate}\nCoret: Rp ${c.rate_coret}\nMaintenance: ${c.maintenance ? "ON" : "OFF"}\nPromo: ${promos}`;
}

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json(await load());
    }
    const body = req.body || {};
    // Pesan dari Telegram
    if (body.update_id !== undefined) {
      if (!WEBHOOK_SECRET || req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET) return res.status(401).end();
      const m = body.message;
      if (m && m.text && String(m.chat.id) === ADMIN_ID) await send(ADMIN_ID, await command(m.text));
      return res.status(200).end();
    }
    const source = req.headers["x-source"];
    if (source === "check-tier") return res.json({ valid: false });
    const c = await load();
    const promo = c.promos[String(body.code || body.promo || "").toUpperCase()];
    if (source === "check-promo")
      return res.json(promo ? { valid: true, persen: promo.persen } : { valid: false, reason: "Kode tidak berlaku" });
    if (source === "website-order") {
      const robux = Number(body.robux);
      const user = String(body.username || "");
      const metode = ["gamepass", "gig"].includes(body.metode) ? body.metode : "username";
      const detail = String(body.detail || "").trim().slice(0, 200);
      const rate = (metode === "gamepass" && c.rate_gp) || (metode === "gig" && c.rate_gig) || c.rate;
      if (c.maintenance || (metode !== "username" && !detail) || !Number.isInteger(robux) || robux < 100 || robux > 10000 || !/^[A-Za-z0-9_]{3,20}$/.test(user))
        return res.status(400).json({ ok: false });
      const harga = Math.floor(robux * rate * (100 - (promo ? promo.persen : 0)) / 100);
      await send(ADMIN_ID, `🛒 ORDER BARU (belum dibayar)\nTipe: ${{ username: "Via Username", gamepass: "Gamepass 5 Hari", gig: "Gift in Gamepass" }[metode]}${metode !== "username" ? "\nDetail: " + detail : ""}${metode === "gamepass" ? "\nHarga gamepass: " + Math.ceil(robux / 0.7) + " Robux" : ""}\nUsername: ${user}\nJumlah: ${robux} Robux\nTotal: Rp ${harga.toLocaleString("id-ID")}\nBayar: ${String(body.payment || "-").slice(0, 40)}`);
      return res.json({ ok: true });
    }
    res.status(404).end();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
};
