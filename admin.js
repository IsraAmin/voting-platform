const $ = (id) => document.getElementById(id);

async function show() {
  const { data: { session } } = await SB.auth.getSession();
  if (!session) return;
  const { data: ok } = await SB.rpc('is_admin');
  if (!ok) { alert('هذا الحساب ليس مسؤولاً.'); await SB.auth.signOut(); return; }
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

let editingId = null;

async function list() {
  const [r, c] = await Promise.all([
    SB.rpc('get_results'),
    SB.from('candidates').select('*').order('id'),
  ]);
  if (r.error || c.error) return alert('تعذّر جلب المرشحين.');
  const data = r.data.map(x => ({ ...c.data.find(y => y.id === x.candidate_id), ...x }));
  $('list').replaceChildren(...data.map(x => {
    const el = document.createElement('div');
    el.className = 'card';
    const span = document.createElement('span');
    span.textContent = `${x.name} (${x.gender === 'female' ? 'أنثى' : 'ذكر'}) — ${x.total} صوت`;
    const edit = document.createElement('button');
    edit.textContent = 'تعديل';
    edit.onclick = () => {
      editingId = x.candidate_id;
      $('edit-name').value = x.name;
      $('edit-gender').value = x.gender === 'female' ? 'female' : 'male';
      $('edit-photo').value = x.photo_url || '';
      $('edit').hidden = false;
      $('edit').scrollIntoView({ behavior: 'smooth' });
    };
    const b = document.createElement('button');
    b.textContent = 'حذف';
    b.disabled = x.total > 0;
    b.onclick = async () => {
      const r = await SB.from('candidates').delete().eq('id', x.candidate_id);
      if (r.error) alert('لم يتم الحذف.');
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
  if (error) return alert('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  show();
};

$('settings').onsubmit = async (e) => {
  e.preventDefault();
  const starts = $('starts').value ? new Date($('starts').value) : null;
  const deadline = new Date($('deadline').value);
  if (starts && starts >= deadline) return alert('يجب أن تكون بداية التصويت قبل نهايته.');
  const { error } = await SB.from('settings')
    .update({ title: $('title').value, starts_at: starts ? starts.toISOString() : null, deadline: deadline.toISOString() })
    .eq('id', true);
  alert(error ? 'لم يتم الحفظ. تأكد من تشغيل كود بداية التصويت في Supabase.' : 'تم الحفظ.');
};

$('add').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await SB.from('candidates').insert({
    name: $('name').value.trim(),
    gender: $('gender').value,
    photo_url: $('photo').value.trim() || null,
  });
  if (error) return alert('لم تتم الإضافة.');
  $('name').value = '';
  $('photo').value = '';
  list();
};

$('edit').onsubmit = async (e) => {
  e.preventDefault();
  if (editingId === null) return;
  const { error } = await SB.from('candidates').update({
    name: $('edit-name').value.trim(),
    gender: $('edit-gender').value,
    photo_url: $('edit-photo').value.trim() || null,
  }).eq('id', editingId);
  if (error) return alert('لم يتم التعديل.');
  editingId = null;
  $('edit').hidden = true;
  list();
};

$('edit-cancel').onclick = () => { editingId = null; $('edit').hidden = true; };

$('reset').onclick = async () => {
  if (!confirm('سيتم حذف جميع الأصوات الحالية نهائياً لبدء تصويت جديد. هل أنتِ متأكدة؟')) return;
  const { data, error } = await SB.from('votes').delete()
    .neq('device_id', '00000000-0000-0000-0000-000000000000').select();
  if (error) return alert('لم يتم الحذف.');
  alert(`تم حذف ${data.length} صوت. الآن حدّث العنوان والمواعيد والمرشحين ثم احفظ.`);
  list();
};

show();
