/** Supabase oturumu: parola, telefondaki uygulamanın kodu, sonra bu tarayıcıda 30 gün açık kalır. Süreyi sunucu denetler. */
const URL = 'https://asukqokhwzosvycgfiix.supabase.co';
/** Herkese açık anahtar; tek başına hiçbir veriyi açmaz. */
const KEY = 'sb_publishable_FNrFn8F1J77rgzwycMDZ1A_AmsAhDs5';
const SAVED = 'yonetim.oturum';

let session = JSON.parse(localStorage.getItem(SAVED) ?? 'null');

function keep(answer) {
  session = answer && { access: answer.access_token, refresh: answer.refresh_token, until: Date.now() + answer.expires_in * 1000 };
  if (session) localStorage.setItem(SAVED, JSON.stringify(session));
  else localStorage.removeItem(SAVED);
}

async function call(path, body, method = 'POST') {
  const headers = { apikey: KEY, 'content-type': 'application/json' };
  if (session) headers.authorization = `Bearer ${session.access}`;
  const answer = await fetch(URL + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await answer.json().catch(() => null);
  if (!answer.ok) throw Object.assign(new Error(data?.msg ?? data?.message ?? `Hata ${answer.status}`), { status: answer.status });
  return data;
}

/** Aynı anda iki sekme yenilerse ikisi de geçersiz kalmasın diye sıraya girer. */
const fresh = () =>
  navigator.locks.request(SAVED, async () => {
    session = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    if (!session || session.until - Date.now() > 60_000) return;
    try {
      keep(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh }));
    } catch (error) {
      if (error.status) keep(null); // sunucu reddetti; bağlantı kopukluğunda oturum durur
      throw error;
    }
  });

export const signedIn = () => session !== null;
export const signIn = async (email, password) => {
  keep(null);
  keep(await call('/auth/v1/token?grant_type=password', { email, password }));
};
/** İkinci adım kuruluysa kimliği, değilse yeni kurulumun karekodu. */
export async function secondStep() {
  await fresh();
  const factors = (await call('/auth/v1/user', undefined, 'GET')).factors ?? [];
  const ready = factors.find((it) => it.factor_type === 'totp' && it.status === 'verified');
  if (ready) return { id: ready.id };
  for (const it of factors) await call(`/auth/v1/factors/${it.id}`, undefined, 'DELETE'); // yarım kalmış kurulum
  const made = await call('/auth/v1/factors', { factor_type: 'totp', friendly_name: 'telefon', issuer: 'Toy Horde' });
  return { id: made.id, picture: made.totp.qr_code, secret: made.totp.secret };
}
export async function confirm(id, code) {
  const { id: challenge_id } = await call(`/auth/v1/factors/${id}/challenge`, {});
  keep(await call(`/auth/v1/factors/${id}/verify`, { challenge_id, code }));
}
export async function signOut() {
  await call('/auth/v1/logout?scope=local', {}).catch(() => undefined);
  keep(null);
}
export async function panel(channel) {
  await fresh();
  return call('/rest/v1/rpc/panel', { ch: channel });
}
