const $ = (id) => document.getElementById(id);
const HOUR = 3600e3;

function deviceId() {
  let id = localStorage.getItem('voter_id');
  if (!id) {
    id = ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
      (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
    localStorage.setItem('voter_id', id);
  }
  return id;
}

function card(text, extra, mine) {
  const el = document.createElement('div');
  el.className = 'card' + (mine ? ' mine' : '');
  const span = document.createElement('span');
  span.textContent = text;
  el.append(span, extra);
  return el;
}

async function load() {
  const device = deviceId();
  const [s, c, m] = await Promise.all([
    SB.from('settings').select('title,deadline').single(),
    SB.from('candidates').select('id,name').order('id'),
    SB.rpc('my_vote', { p_device: device }),
  ]);
  if (s.error || c.error || m.error) { $('status').textContent = 'حصل خطأ، حدّث الصفحة.'; return; }

  $('title').textContent = s.data.title;
  const deadline = s.data.deadline ? new Date(s.data.deadline) : null;
  const mine = m.data[0];
  const list = $('list');

  if (deadline && Date.now() >= deadline) {
    const r = await SB.rpc('get_results');
    if (r.error) { $('status').textContent = 'حصل خطأ، حدّث الصفحة.'; return; }
    $('status').textContent = 'انتهى التصويت. دي النتيجة:';
    list.replaceChildren(...r.data.map(x => {
      const n = document.createElement('strong');
      n.textContent = x.total;
      return card(x.name, n, mine && mine.candidate_id === x.candidate_id);
    }));
    return;
  }

  const lockAt = mine ? new Date(mine.first_voted_at).getTime() + HOUR : null;
  const locked = mine && Date.now() >= lockAt;

  if (!deadline) $('status').textContent = 'التصويت لسه ما بدأ.';
  else if (!mine) $('status').textContent = 'اختار مرشح واحد. بتقدر تغير خلال ساعة من تصويتك.';
  else if (locked) $('status').textContent = 'صوتك اتثبت. النتيجة بتظهر بعد انتهاء التصويت.';
  else $('status').textContent = `صوتك اتسجل. باقي ليك ${Math.ceil((lockAt - Date.now()) / 60000)} دقيقة لو داير تغيره.`;

  list.replaceChildren(...c.data.map(x => {
    const chosen = mine && mine.candidate_id === x.id;
    const b = document.createElement('button');
    b.textContent = chosen ? 'اختيارك ✓' : 'صوّت';
    b.disabled = !deadline || chosen || locked;
    b.onclick = async () => {
      b.disabled = true;
      const { error } = await SB.rpc('cast_vote', { p_device: device, p_candidate: x.id });
      if (error) alert(error.message.includes('vote_locked') ? 'فات وقت التغيير.'
        : error.message.includes('voting_closed') ? 'التصويت مقفول.' : 'ما اتسجل، جرب تاني.');
      load();
    };
    return card(x.name, b, chosen);
  }));
}

load();
setInterval(load, 30000);
