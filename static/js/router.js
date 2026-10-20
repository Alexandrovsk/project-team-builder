const Router = {
  show(id){
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  },
  page(root, name){
    const el = document.querySelector(root);
    el.querySelectorAll('[data-page]').forEach(p => p.classList.add('hidden'));
    const t = el.querySelector(`[data-page="${name}"]`);
    if(t) t.classList.remove('hidden');
  },
  toggleDropdown(id){
    const dd = document.getElementById(id);
    const open = dd.classList.contains('show');
    document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
    if(!open) dd.classList.add('show');
  }
};
document.addEventListener('click', e => {
  if(!e.target.closest('.user-info'))
    document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
});