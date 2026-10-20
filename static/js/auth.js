const Auth = {
  showLogin(){
    document.getElementById('auth-title').textContent = 'АВТОРИЗАЦИЯ';
    document.getElementById('auth-login-form').classList.remove('hidden');
    document.getElementById('auth-register-form').classList.add('hidden');
  },
  showRegister(){
    document.getElementById('auth-title').textContent = 'РЕГИСТРАЦИЯ';
    document.getElementById('auth-login-form').classList.add('hidden');
    document.getElementById('auth-register-form').classList.remove('hidden');
  },
  onRegisterRoleChange(){
    const role = document.getElementById('reg-role').value;
    document.getElementById('reg-group').style.display = role === 'student' ? 'block' : 'none';
  },
  async login(){
    try{
      State.user = await API.post('/api/auth/login', {
        login: document.getElementById('login').value.trim(),
        password: document.getElementById('password').value
      });
      await App.routeToUser();
    }catch(e){ alert(e.message); }
  },
  async register(){
    const role = document.getElementById('reg-role').value;
    try{
      State.user = await API.post('/api/auth/register', {
        login: document.getElementById('reg-login').value.trim(),
        password: document.getElementById('reg-password').value,
        full_name: document.getElementById('reg-name').value.trim(),
        role: role,
        group_name: role === 'student' ? document.getElementById('reg-group').value.trim() : null
      });
      await App.routeToUser();
    }catch(e){ alert(e.message); }
  },
  async logout(){
    if(!confirm('Выйти из профиля?')) return;
    try{ await API.post('/api/auth/logout'); }catch{}
    State.user = null; State.project = null;
    Router.show('screen-auth'); Auth.showLogin();
  }
};