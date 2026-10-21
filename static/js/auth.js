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
    async register() {
        const login = document.getElementById('reg-login').value.trim();
        const pwd = document.getElementById('reg-password').value;
        const full_name = document.getElementById('reg-name').value.trim();
        const group_name = document.getElementById('reg-group').value.trim();

        if (login.length < 3) { alert('Логин должен быть не короче 3 символов'); return; }
        if (pwd.length < 6) { alert('Пароль должен быть не короче 6 символов'); return; }
        if (!full_name) { alert('Укажите ФИО'); return; }
        if (!group_name) { alert('Укажите группу'); return; }

        try {
            State.user = await API.post('/api/auth/register', {
                login, password: pwd, full_name, group_name
            });
            await App.routeToUser();
        } catch (e) { alert(e.message); }
    },
  async logout(){
    if(!confirm('Выйти из профиля?')) return;
    try{ await API.post('/api/auth/logout'); }catch{}
    State.user = null; State.project = null;
    Router.show('screen-auth'); Auth.showLogin();
  }
};