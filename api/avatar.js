export default async function handler(req, res) {
  const username = String(req.query.username || '').trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ found: false });
  }

  try {
    const r = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: true })
    });
    if (!r.ok) throw new Error(r.status);
    const user = (await r.json()).data[0];
    if (!user) return res.status(200).json({ found: false });

    const t = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${user.id}&size=150x150&format=Png`);
    const avatar = t.ok ? (await t.json()).data[0]?.imageUrl : null;

    res.status(200).json({ found: true, id: user.id, name: user.name, avatar });
  } catch {
    res.status(502).json({ error: 'Roblox tidak bisa dihubungi' });
  }
}
