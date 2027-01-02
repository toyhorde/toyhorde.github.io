import { balance } from './balance.js';
import { bars, number } from './charts.js';
import * as session from './session.js';

const main = document.getElementById('main');
function h(tag, attrs = {}, ...children) {
  const it = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name.startsWith('on')) it.addEventListener(name.slice(2), value);
    else it.setAttribute(name, value);
  }
  it.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return it;
}
const show = (...children) => main.replaceChildren(...children);
const field = (label, attrs) => h('label', {}, label, h('input', { required: '', ...attrs }));

/** Gönderilirken düğme kilitlenir; hata formun içinde yazar. */
function form(title, parts, button, send) {
  const error = h('p', { class: 'error', role: 'alert', hidden: '' });
  const submit = h('button', { class: 'main' }, button);
  return h('form', { class: 'card login', onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    try {
      await send(new FormData(event.target));
    } catch (problem) {
      error.textContent = problem.status ? 'Olmadı. Bilgileri kontrol edip yeniden dene.' : 'Bağlantı kurulamadı.';
      error.hidden = false;
      submit.disabled = false;
    }
  } }, h('h1', {}, title), ...parts, error, submit);
}

const askPassword = () =>
  show(form('Toy Horde yönetim', [
    field('E-posta', { name: 'email', type: 'email', autocomplete: 'username' }),
    field('Parola', { name: 'password', type: 'password', autocomplete: 'current-password' }),
  ], 'Devam', async (data) => {
    await session.signIn(data.get('email'), data.get('password'));
    await askCode();
  }));

async function askCode() {
  const step = await session.secondStep();
  const setup = step.picture
    ? [h('p', {}, 'Telefonundaki doğrulama uygulamasıyla (örneğin Parolalar veya Google Authenticator) bu karekodu okut.'),
       h('img', { src: step.picture, alt: 'Doğrulama uygulaması karekodu' }),
       h('p', {}, 'Okutamazsan elle gir: ', h('code', {}, step.secret))]
    : [h('p', {}, 'Doğrulama uygulamandaki 6 haneli kodu yaz. Bu tarayıcıda 30 gün bir daha sorulmaz.')];
  show(form(step.picture ? 'İki adımlı girişi kur' : 'Doğrulama kodu', [
    ...setup,
    field('Kod', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6 }),
  ], 'Giriş yap', async (data) => {
    await session.confirm(step.id, data.get('code'));
    await open();
  }));
}

const shift = (day, by) => new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10);
const short = (day) => new Date(day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const time = (seconds) => {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
};
const EMPTY = { fresh: 0, players: 0, back: 0, seconds: 0, m5: 0, m15: 0, m30: 0, m60: 0, ads: 0 };
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);
const share = (part, whole) => (whole > 0 ? `%${Math.round((part / whole) * 100)}` : '–');

/** Seçilen günler; veri olmayan gün sıfırdır, Apple'ın raporu gelmemiş gün boş kalır. */
function rows(data, count) {
  const played = new Map(data.days.map((it) => [it.day, it]));
  const loaded = new Map(data.downloads.map((it) => [it.day, it]));
  return Array.from({ length: count }, (_, i) => {
    const day = shift(data.today, i - count + 1);
    return { ...EMPTY, ...played.get(day), day, units: loaded.get(day)?.units ?? null,
      sales: loaded.get(day)?.sales ?? null, before: played.get(shift(day, -1))?.fresh ?? 0 };
  });
}

const tile = (label, value, note) => h('div', { class: 'card tile' }, h('p', {}, label), h('b', {}, value), h('p', {}, note));
const card = (title, note, ...content) => h('section', { class: 'card' }, h('h2', {}, title), note && h('p', {}, note), ...content);
const table = (heads, lines) =>
  h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((it) => h('th', {}, it)))),
    h('tbody', {}, ...lines.map((line) => h('tr', {}, ...line.map((it) => h('td', {}, String(it))))))));
const daily = (list, value, say) =>
  bars(list.map((it) => ({ value: value(it) ?? 0, label: short(it.day), tip: `${short(it.day)}: ${say(it)}` })), 'Gün gün');

function tiles(data, list) {
  const today = list.at(-1);
  const last = data.downloads.at(-1);
  return h('div', { class: 'tiles' },
    tile('Toplam indirme', number(sum(data.downloads, 'units')), last ? `${short(last.day)} gününe kadar` : 'Apple raporu bekleniyor'),
    tile('Bugün oynayan', number(today.players), `dün ${number(list.at(-2).players)}`),
    tile('Bugün kişi başı', time(today.players ? today.seconds / today.players : 0), `toplam ${time(today.seconds)}`),
    tile('Ertesi gün dönen', share(sum(list, 'back'), sum(list, 'before')), 'seçilen günlerde'),
    tile('İzlenen reklam', number(sum(list, 'ads')), 'seçilen günlerde'),
    tile('Satın alma', number(sum(data.downloads, 'sales')), 'toplam'));
}

function levels(data) {
  const reached = data.levels.slice(0, 60);
  if (reached.length === 0) return card('Hangi bölüme geldiler?', 'Henüz veri yok.');
  const lost = reached.map((it, i) => (i < reached.length - 1 ? it.players - reached[i + 1].players : 0));
  // Birkaç kişilik bölümde oran yanıltır; en az 20 kişinin ulaştığı bölümler yarışır.
  const rate = reached.map((it, i) => (it.players >= 20 ? lost[i] / it.players : 0));
  const worst = Math.max(...rate) > 0 ? rate.indexOf(Math.max(...rate)) : -1;
  const chart = bars(reached.map((it, i) => ({ value: it.players, label: String(it.level), hot: i === worst,
    tip: `${it.level}. bölüm: ${number(it.players)} oyuncu ulaştı, ${number(lost[i])} kişi burada kaldı` })),
    'Bölüme ulaşan oyuncu', innerWidth < 700 ? {} : { width: 1060, height: 260 });
  const hard = worst < 0 ? null : h('p', { class: 'error' },
    `▲ En çok ${reached[worst].level}. bölümde kalınıyor: ulaşan ${number(reached[worst].players)} oyuncudan ${number(lost[worst])} kişi (${share(lost[worst], reached[worst].players)}) sonrakine geçmedi.`);
  return card('Hangi bölüme geldiler?', 'Her çubuk o bölüme ulaşan oyuncu sayısı.', chart, hard);
}

function dashboard(data, count) {
  const list = rows(data, count);
  const average = (it) => (it.players ? it.seconds / it.players : 0);
  const players = sum(list, 'players');
  return [
    tiles(data, list),
    h('div', { class: 'two' },
      card('İndirme', 'Apple raporu bir gün gecikir.', daily(list, (it) => it.units, (it) => (it.units === null ? 'rapor yok' : `${number(it.units)} indirme`))),
      card('Oynayan', 'O gün oyunu açan kişi.', daily(list, (it) => it.players, (it) => `${number(it.players)} oyuncu`)),
      card('Kişi başı süre (dakika)', null, daily(list, (it) => Math.round(average(it) / 60), (it) => time(average(it)))),
      card('Ne kadar oynuyorlar?', 'Seçilen günlerde, o gün bu kadar oynayanlar.', table(['Süre', 'Oyuncu günü', 'Oran'],
        [['Hepsi', 'players'], ['En az 5 dakika', 'm5'], ['En az 15 dakika', 'm15'], ['En az 30 dakika', 'm30'], ['En az 1 saat', 'm60']]
          .map(([name, key]) => [name, number(sum(list, key)), share(sum(list, key), players)])))),
    levels(data),
    card('Gün gün', null, table(['Gün', 'İndirme', 'İlk kez açan', 'Oynayan', 'Kişi başı', 'Toplam süre', 'Ertesi gün dönen', 'Reklam', 'Satın alma'],
      [...list].reverse().map((it) => [short(it.day), it.units === null ? '–' : number(it.units), number(it.fresh), number(it.players),
        time(average(it)), time(it.seconds), share(it.back, it.before), number(it.ads), it.sales === null ? '–' : number(it.sales)]))),
    card('Oyun sürümü', 'Son günde açanların güncellemesi.', table(['Güncelleme', 'Oyuncu'], data.builds.map((it) => [
      new Date(it.build).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }), number(it.players)]))),
  ];
}

/** [3, 4, 5, 9] => "3-5, 9" */
const ranges = (list) => list.reduce((runs, it) => {
  const last = runs.at(-1);
  if (last && last[1] === it - 1) last[1] = it;
  else runs.push([it, it]);
  return runs;
}, []).map(([from, to]) => (from === to ? from : `${from}-${to}`)).join(', ') || '–';
const percent = (part) => `%${Math.round(part * 100)}`;

function balanceView() {
  const { weapons, rivals, bosses, giants, star, showTime, rageAt, dare } = balance;
  const thousand = (hp) => Math.round(hp / 100) / 10;
  return [
    card('Silahlar', `Bir askerin, yükseltmesiz ve bütün mermileri isabet ederse saniyede verdiği hasar. Her bölüm Tabanca ile başlar; ekip ilk üç silahlı kapıda o bölümün silahına yetişir. Son silahtan sonraki her sandık bir yıldızdır: hasar +${percent(star)}.`,
      table(['Silah', 'Boss gücü', 'Artış', 'Sürü gücü', 'Atış/sn', 'Mermi hasarı', 'Mermi', 'Yolda yetişilen bölüm', 'Özellik'],
        weapons.map((it, i) => [it.name, number(it.single), i ? `+${percent(it.single / weapons[i - 1].single - 1)}` : '–', number(it.horde), number(it.rate),
          number(it.damage), it.pellets, ranges(it.starts), it.trait]))),
    card('Özel silahlar', 'Yerine geçtiği silahın sürü gücüne göre.',
      table(['Silah', 'Sürüye karşı', 'Bossa karşı', 'Özellik'], rivals.map((it) => [it.name, percent(it.horde), percent(it.giant), it.trait]))),
    card('Boss canı (bin)', 'İlk 30 bölüm. Sonrakiler bunlardan karılır ve giderek sertleşir.',
      bars(bosses.map((it) => ({ value: thousand(it.hp), label: String(it.level), tip: `${it.level}. bölüm, ${it.name}: ${number(it.hp)} can` })),
        'Bölüm bölüm boss canı', innerWidth < 700 ? {} : { width: 1060, height: 260 }),
      h('p', {}, `Ekip çok güçlüyse boss yine de yaklaşık ${showTime} saniye dayanacak kadar can alır. ${dare.after} bölümü üst üste ilk denemede geçene can ${percent(dare.harder)} ile ${percent(dare.most)} arası artar. Canı ${percent(rageAt)} altına inince boss kızar.`)),
    card('Bölüm bölüm bosslar', 'Zombi dayanıklılığı, zombilerin can çarpanıdır; yol ilerledikçe ayrıca artar.',
      table(['Bölüm', 'Boss', 'Can', 'Yanındaki zombi', 'Zombi dayanıklılığı', 'Yolda yetişilen silah', 'Dünya'],
        bosses.map((it) => [it.level, it.name, number(it.hp), it.escort, `x${number(it.toughness)}`, it.weapon, it.world]))),
    card('Boss saldırıları', 'Yüzde, isabet ederse ekibin ne kadarını götürdüğüdür.',
      table(['Boss', 'Bölümler', 'Saldırılar'], giants.map((it) => [it.name, ranges(it.levels), it.attacks.join(' · ')]))),
  ];
}

const chosen = { view: 'players',  channel: 'live', days: 14 };
async function open() {
  let data;
  try {
    data = await session.panel(chosen.channel);
  } catch (problem) {
    if (!session.signedIn() || problem.status === 401) return askPassword();
    if (problem.message === 'oturum bitti') return askCode();
    return show(h('div', { class: 'card login' }, h('h1', {}, problem.message === 'yetki yok' ? 'Bu hesabın yetkisi yok' : 'Veriler alınamadı'),
      h('button', { class: 'main', onclick: open }, 'Yeniden dene'), h('button', { onclick: leave }, 'Çıkış yap')));
  }
  const pick = (key, label, options) => {
    const box = h('select', { 'aria-label': label, onchange: () => { chosen[key] = key === 'days' ? Number(box.value) : box.value; void open(); } },
      ...options.map(([value, text]) => h('option', { value }, text)));
    box.value = String(chosen[key]);
    return box;
  };
  const players = chosen.view === 'players';
  show(h('header', {}, h('h1', {}, 'Toy Horde yönetim'),
    pick('view', 'Bölüm', [['players', 'Oyuncular'], ['balance', 'Silahlar ve bosslar']]),
    players && pick('days', 'Kaç gün', [[7, 'Son 7 gün'], [14, 'Son 14 gün'], [30, 'Son 30 gün'], [90, 'Son 90 gün']]),
    players && pick('channel', 'Hangi oyun', [['live', 'App Store'], ['test', 'Deneme (TestFlight)']]),
    players && h('button', { onclick: open }, 'Yenile'), h('button', { onclick: leave }, 'Çıkış')),
    ...(players ? dashboard(data, chosen.days) : balanceView()));
}
async function leave() {
  await session.signOut();
  askPassword();
}

const tip = document.getElementById('tip');
document.addEventListener('pointermove', ({ target, clientX, clientY }) => {
  const text = target.closest?.('[data-tip]')?.dataset.tip;
  tip.hidden = !text;
  if (!text) return;
  tip.textContent = text;
  tip.style.left = `${Math.max(8, Math.min(clientX + 14, innerWidth - tip.offsetWidth - 8))}px`;
  tip.style.top = `${clientY + 16}px`;
});
if (session.signedIn()) void open();
else askPassword();
