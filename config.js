// المفتاح ده من النوع العام (publishable) وآمن يكون في الكود. الحماية في قاعدة البيانات.
window.SB = supabase.createClient(
  'https://ltavmoumuamvyqrygrpy.supabase.co',
  'sb_publishable_OIdg4djh3T09djI7icPNEQ_NIY0h8vq'
);

function applyTheme(s) {
  if (!s) return;
  const root = document.documentElement.style;
  if (/^#[0-9a-f]{6}$/i.test(s.bg_color || '')) root.setProperty('--yellow', s.bg_color);
  if (/^#[0-9a-f]{6}$/i.test(s.shade_color || '')) root.setProperty('--yellow-2', s.shade_color);
  if (/^#[0-9a-f]{6}$/i.test(s.button_color || '')) root.setProperty('--black', s.button_color);
}
