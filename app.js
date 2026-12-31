const $ = (id) => document.getElementById(id);
const HOUR = 3600e3;
let selected = null;      // المرشح المختار حالياً في الشاشة
let state = null;         // آخر بيانات جات من Supabase
let onThanks = false;     // عشان التحديث الدوري ما يطلّع الزول من شاشة الشكر

function deviceId() {
  let id = localStorage.getItem('voter_id');
  if (!id) {
    id = ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
      (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
    localStorage.setItem('voter_id', id);
  }
  return id;
}

// صورة افتراضية بتبيّن ذكر ولا أنثى لو ما في صورة حقيقية
function defaultAvatar(gender) {
  const female = gender === 'female';
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    ${female
      ? `<path d="M32 4c11 0 18 8 18 19 0 8-3 14-7 18l4 13H17l4-13c-4-4-7-10-7-18C14 12 21 4 32 4z" fill="#111005"/>
         <circle cx="32" cy="24" r="10" fill="#ffd400"/>`
      : `<circle cx="32" cy="22" r="12" fill="#111005"/>
         <path d="M20 20c1-8 6-12 12-12s11 4 12 12c-3-4-7-6-12-6s-9 2-12 6z" fill="#ffd400"/>`}
    <path d="M10 58c2-11 11-16 22-16s20 5 22 16z" fill="#111005"/>
  </svg>`;
}

function candidateCard(x, i, opts) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card' + (opts.selected ? ' selected' : '') + (opts.mine ? ' mine' : '');
  el.style.setProperty('--i', i);
  el.setAttribute('role', 'radio');
  el.setAttribute('aria-checked', opts.selected ? 'true' : 'false');
  el.disabled = !!opts.disabled;

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  if (x.photo_url && /^https:\/\//.test(x.photo_url)) {
    const img = document.createElement('img');
    img.src = x.photo_url;
    img.alt = x.name;
    img.onerror = () => { avatar.innerHTML = defaultAvatar(x.gender); };
    avatar.append(img);
  } else {
    avatar.innerHTML = defaultAvatar(x.gender);
  }

  const who = document.createElement('span');
  who.className = 'who';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = x.name;
  const hint = document.createElement('span');
  hint.className = 'hint';
  hint.textContent = opts.hint;
  who.append(name, hint);

  const pick = document.createElement('span');
  pick.className = 'pick';
  pick.textContent = '✓';

  el.append(avatar, who, pick);
  if (opts.onPick) el.onclick = opts.onPick;
  return el;
}

function showThanks(candidateName, minutesLeft) {
  onThanks = true;
  window.scrollTo({ top: 0, behavior: 'instant' });   // الصفحة تظهر من الأول
  $('vote-screen').hidden = true;
  $('thanks-screen').hidden = false;
  $('status').textContent = '';
  $('thanks-detail').textContent = minutesLeft > 0
    ? `اخترت ${candidateName}. يمكنك تغيير صوتك خلال ${minutesLeft} دقيقة.`
    : `اخترت ${candidateName}. تم تثبيت صوتك.`;
  $('change').hidden = minutesLeft <= 0;
  // إعادة تشغيل الأنيميشن كل مرة تظهر الشاشة
  const screen = $('thanks-screen');
  screen.style.animation = 'none';
  void screen.offsetWidth;
  screen.style.animation = '';
}

function render() {
  const { settings, candidates, mine } = state;
  $('title').textContent = settings.title;
  const deadline = settings.deadline ? new Date(settings.deadline) : null;
  const list = $('list');
  $('error').hidden = true;

  if (state.results) {
    onThanks = false;
    $('thanks-screen').hidden = true;
    $('vote-screen').hidden = false;
    $('confirm').hidden = true;
    $('status').textContent = 'انتهى التصويت. هذه هي النتيجة:';
    const top = Math.max(1, ...state.results.map(x => Number(x.total)));
    list.replaceChildren(...state.results.map((r, i) => {
      const x = { ...candidates.find(c => c.id === r.candidate_id), ...r };
      const el = candidateCard(x, i, {
        mine: mine && mine.candidate_id === x.candidate_id,
        selected: mine && mine.candidate_id === x.candidate_id,
        disabled: true,
        hint: mine && mine.candidate_id === x.candidate_id ? 'اختيارك' : [x.department, x.gender === 'female' ? 'مرشحة' : 'مرشح'].filter(Boolean).join(' • '),
      });
      const total = document.createElement('strong');
      total.className = 'total';
      total.textContent = x.total;
      el.querySelector('.pick').replaceWith(total);
      const bar = document.createElement('span');
      bar.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = `${(Number(x.total) / top) * 100}%`;
      bar.append(fill);
      el.querySelector('.who').append(bar);
      return el;
    }));
    return;
  }

  const startsAt = settings.starts_at ? new Date(settings.starts_at) : null;
  const notStarted = startsAt && Date.now() < startsAt;
  const lockAt = mine ? new Date(mine.first_voted_at).getTime() + HOUR : null;
  const locked = mine && Date.now() >= lockAt;
  const minutesLeft = mine && !locked ? Math.ceil((lockAt - Date.now()) / 60000) : 0;

  if (!deadline) $('status').textContent = 'لم يبدأ التصويت بعد.';
  else if (notStarted) $('status').textContent = `يبدأ التصويت في ${startsAt.toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' })}.`;
  else if (!mine) $('status').textContent = 'اختر مرشحاً واحداً، ثم أكّد تصويتك.';
  else if (locked) $('status').textContent = 'تم تثبيت صوتك. ستظهر النتيجة بعد انتهاء التصويت.';
  else $('status').textContent = `تم تسجيل صوتك. تبقّى لك ${minutesLeft} دقيقة إذا أردت تغييره.`;

  if (selected === null && mine) selected = mine.candidate_id;

  list.replaceChildren(...candidates.map((x, i) => candidateCard(x, i, {
    selected: selected === x.id,
    mine: mine && mine.candidate_id === x.id,
    disabled: !deadline || notStarted || locked,
    hint: selected === x.id ? 'تم الاختيار ✓'
      : mine && mine.candidate_id === x.id ? 'اختيارك الحالي'
      : [x.department, `${x.gender === 'female' ? 'مرشحة' : 'مرشح'} • اضغط للاختيار`].filter(Boolean).join(' • '),
    onPick: () => { selected = x.id; render(); },
  })));

  const confirm = $('confirm');
  confirm.hidden = false;
  confirm.disabled = !deadline || notStarted || locked || selected === null
    || (mine && selected === mine.candidate_id);
  confirm.textContent = mine && selected !== mine.candidate_id
    ? 'تأكيد تغيير الصوت' : 'تأكيد التصويت';
}

async function load() {
  const device = deviceId();
  const [s, c, m] = await Promise.all([
    SB.from('settings').select('*').single(),
    SB.from('candidates').select('*').order('id'),
    SB.rpc('my_vote', { p_device: device }),
  ]);
  if (s.error || c.error || m.error) { $('status').textContent = 'حدث خطأ، حدّث الصفحة.'; return; }

  applyTheme(s.data);
  state = { settings: s.data, candidates: c.data, mine: m.data[0] || null, results: null };
  const deadline = s.data.deadline ? new Date(s.data.deadline) : null;
  if (deadline && Date.now() >= deadline) {
    const r = await SB.rpc('get_results');
    if (r.error) { $('status').textContent = 'حدث خطأ، حدّث الصفحة.'; return; }
    state.results = r.data;
  }
  if (!onThanks || state.results) render();
  tickCountdown();
}

$('confirm').onclick = async () => {
  if (selected === null || !state) return;
  const confirm = $('confirm');
  confirm.disabled = true;
  confirm.textContent = 'جارٍ الحفظ...';
  const { data, error } = await SB.rpc('cast_vote', {
    p_device: deviceId(), p_candidate: selected,
  });
  if (error) {
    const message = error.message.includes('voting_not_started') ? 'لم يبدأ التصويت بعد.'
      : error.message.includes('vote_locked') ? 'انتهى وقت التغيير.'
      : error.message.includes('voting_closed') ? 'التصويت مغلق.'
      : 'لم يتم التسجيل، حاول مرة أخرى.';
    await load();
    const box = $('error');
    box.textContent = message;
    box.hidden = false;
    return;
  }
  const chosen = state.candidates.find(x => x.id === selected);
  const firstAt = data ? new Date(data).getTime() : Date.now();
  const minutesLeft = Math.max(0, Math.ceil((firstAt + HOUR - Date.now()) / 60000));
  await load();               // تحديث البيانات في الخلفية
  showThanks(chosen ? chosen.name : '', minutesLeft);
};

$('change').onclick = () => {
  onThanks = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('thanks-screen').hidden = true;
  $('vote-screen').hidden = false;
  render();
};

const FLIP_UNITS = [['days', 'أيام'], ['hours', 'ساعات'], ['minutes', 'دقائق'], ['seconds', 'ثواني']];
let flipDigits = null;   // { days: [digitEl, digitEl], ... }

function buildFlipClock() {
  flipDigits = {};
  $('flip-row').replaceChildren(...FLIP_UNITS.map(([key, label]) => {
    const unit = document.createElement('div');
    unit.className = 'flip-unit';
    const d = document.createElement('div');
    d.className = 'flip-digit';
    d.dataset.value = '';
    d.innerHTML = '<div class="fd-half fd-top"><span>00</span></div>'
      + '<div class="fd-half fd-bottom"><span>00</span></div>'
      + '<div class="fd-flip fd-flip-top"><span>00</span></div>'
      + '<div class="fd-flip fd-flip-bottom"><span>00</span></div>';
    flipDigits[key] = d;
    const name = document.createElement('span');
    name.className = 'flip-name';
    name.textContent = label;
    unit.append(d, name);
    return unit;
  }));
}

function setFlipDigit(d, value) {
  if (d.dataset.value === value) return;
  const old = d.dataset.value || value;
  d.dataset.value = value;
  const top = d.querySelector('.fd-top span');
  const bottom = d.querySelector('.fd-bottom span');
  const flipTop = d.querySelector('.fd-flip-top span');
  const flipBottom = d.querySelector('.fd-flip-bottom span');
  if (old === value) { top.textContent = bottom.textContent = value; return; }
  top.textContent = value;          // النص الفوق الجديد بيظهر ورا الورقة البتتقلب
  bottom.textContent = old;
  flipTop.textContent = old;        // الورقة الفوق القديمة بتنزل
  flipBottom.textContent = value;   // والورقة التحت الجديدة بتطلع
  d.classList.remove('flipping');
  void d.offsetWidth;
  d.classList.add('flipping');
  clearTimeout(d._flipTimer);
  d._flipTimer = setTimeout(() => {
    bottom.textContent = value;
    d.classList.remove('flipping');
  }, 650);
}

function tickCountdown() {
  const box = $('countdown');
  if (!state || onThanks) { box.hidden = true; return; }
  const { starts_at, deadline } = state.settings;
  const now = Date.now();
  let target = null, label = '';
  if (starts_at && now < new Date(starts_at)) { target = new Date(starts_at); label = 'يبدأ التصويت بعد'; }
  else if (deadline && now < new Date(deadline)) { target = new Date(deadline); label = 'ينتهي التصويت بعد'; }
  if (!target) { box.hidden = true; return; }
  let s = Math.max(0, Math.floor((target - now) / 1000));
  const parts = {
    days: Math.floor(s / 86400),
    hours: Math.floor(s % 86400 / 3600),
    minutes: Math.floor(s % 3600 / 60),
    seconds: s % 60,
  };
  $('countdown-label').textContent = label;
  if (!flipDigits) buildFlipClock();
  for (const [key, value] of Object.entries(parts)) {
    setFlipDigit(flipDigits[key], String(Math.min(value, 99)).padStart(2, '0'));
  }
  box.hidden = false;
  if (target - now <= 1000) load();
}

load();
setInterval(load, 30000);
setInterval(tickCountdown, 1000);

// زر لوحة التحكم يظهر فقط للحساب المسؤول المسجّل دخوله في هذا الجهاز
async function showAdminLinkIfAdmin() {
  try {
    const { data: { session } } = await SB.auth.getSession();
    if (!session) return;
    const { data: ok } = await SB.rpc('is_admin');
    $('admin-link').hidden = !ok;
  } catch (_) { /* يبقى الزر مخفياً */ }
}
showAdminLinkIfAdmin();
SB.auth.onAuthStateChange(() => showAdminLinkIfAdmin());
