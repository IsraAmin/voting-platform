const $ = (id) => document.getElementById(id);

async function show() {
  const { data: { session } } = await SB.auth.getSession();
  if (!session) return;
  const { data: ok } = await SB.rpc('is_admin');
  if (!ok) { alert('الحساب ده ما أدمن.'); await SB.auth.signOut(); return; }
  $('login').hidden = true;
  $('panel').hidden = false;

  const { data: s } = await SB.from('settings').select('*').single();
  $('title').value = s.title;
  const toLocal = (v) => {
    const d = new Date(v);
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  if (s.starts_at) $('starts').value = toLocal(s.starts_at);
  if (s.deadline) $('deadline').value = toLocal(s.deadline);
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
    const edit = document.createElement('button');
    edit.textContent = 'تعديل';
    edit.onclick = async () => {
      const name = prompt('اسم المرشح:', x.name);
      if (name === null) return;
      const clean = name.trim();
      if (!clean || clean.length > 100) return alert('الاسم ما صحيح.');
      const r = await SB.from('candidates').update({ name: clean }).eq('id', x.candidate_id);
      if (r.error) alert('ما اتعدّل.');
      list();
    };
    const b = document.createElement('button');
    b.textContent = 'حذف';
    b.disabled = x.total > 0;
    b.onclick = async () => {
      const r = await SB.from('candidates').delete().eq('id', x.candidate_id);
      if (r.error) alert('ما اتحذف.');
      list();
    };
    span.style.flex = '1';
    el.append(span, edit, b);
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
  const starts = $('starts').value ? new Date($('starts').value) : null;
  const deadline = new Date($('deadline').value);
  if (starts && starts >= deadline) return alert('بداية التصويت لازم تكون قبل نهايته.');
  const { error } = await SB.from('settings')
    .update({ title: $('title').value, starts_at: starts ? starts.toISOString() : null, deadline: deadline.toISOString() })
    .eq('id', true);
  alert(error ? 'ما اتحفظ. اتأكدي إنك شغّلتي كود بداية التصويت في Supabase.' : 'اتحفظ.');
};

$('add').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await SB.from('candidates').insert({ name: $('name').value.trim() });
  if (error) return alert('ما اتضاف.');
  $('name').value = '';
  list();
};

show();
