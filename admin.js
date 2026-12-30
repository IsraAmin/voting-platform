const $ = (id) => document.getElementById(id);

async function show() {
  const { data: { session } } = await SB.auth.getSession();
  if (!session) return;
  const { data: ok } = await SB.rpc('is_admin');
  if (!ok) { alert('الحساب ده ما أدمن.'); await SB.auth.signOut(); return; }
  $('login').hidden = true;
  $('panel').hidden = false;

  const { data: s } = await SB.from('settings').select('title,deadline').single();
  $('title').value = s.title;
  if (s.deadline) {
    const d = new Date(s.deadline);
    $('deadline').value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  await list();
}

async function list() {
  const { data, error } = await SB.rpc('get_results');
  if (error) return alert('ما قدرت أجيب المرشحين.');
  $('list').replaceChildren(...data.map(x => {
    const el = document.createElement('div');
    el.className = 'card';
    const span = document.createElement('span');
    span.textContent = `${x.name} — ${x.total} صوت`;
    const b = document.createElement('button');
    b.textContent = 'حذف';
    b.disabled = x.total > 0;
    b.onclick = async () => {
      const r = await SB.from('candidates').delete().eq('id', x.candidate_id);
      if (r.error) alert('ما اتحذف.');
      list();
    };
    el.append(span, b);
    return el;
  }));
}

$('login').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await SB.auth.signInWithPassword({ email: $('email').value, password: $('password').value });
  if (error) return alert('الإيميل أو كلمة السر غلط.');
  show();
};

$('settings').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await SB.from('settings')
    .update({ title: $('title').value, deadline: new Date($('deadline').value).toISOString() })
    .eq('id', true);
  alert(error ? 'ما اتحفظ.' : 'اتحفظ.');
};

$('add').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await SB.from('candidates').insert({ name: $('name').value.trim() });
  if (error) return alert('ما اتضاف.');
  $('name').value = '';
  list();
};

show();
