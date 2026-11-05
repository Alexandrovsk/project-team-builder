const Student = {
    async load() {
        State.project = await API.get('/api/projects/my');
    },

    async go(section) {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));

        if (section === 'profile') {
            this.renderProfileFields();
            Router.page('#student-content', 'profile');
            return;
        }

        if (section === 'project') {
            await this.load();
            const p = State.project;
            if (!p) {
                Router.page('#student-content', 'waiting');
                return;
            }

            // Если анкета не заполнена — показываем форму
            if (!p.survey) {
                this.renderSurvey(p);
                Router.page('#student-content', 'survey');
                return;
            }

            // Если анкета есть, но команды нет — показываем ожидание
            if (!p.myTeam) {
                Router.page('#student-content', 'waiting');
                return;
            }

            // Если команда есть — показываем состав
            this.renderTeam(p.myTeam);
            Router.page('#student-content', 'team');
            return;
        }
    },

    /* ---------- ПРОФИЛЬ ---------- */
    renderProfileFields() {
        const u = State.user;
        document.getElementById('p-uid').textContent = u.uid;
        document.getElementById('p-login').textContent = u.login;
        document.getElementById('p-fullname').textContent = u.full_name;
        document.getElementById('p-group').textContent = u.group_name || '—';
        document.getElementById('p-rating').textContent = u.rating || '—';
    },

    editField(field) {
        document.getElementById('profile-edit-box').classList.remove('hidden');
        document.getElementById('profile-password-box').classList.add('hidden');
        document.getElementById('profile-edit-field').textContent = field === 'login' ? 'логин' : 'ФИО';
        const input = document.getElementById('profile-edit-input');
        input.value = field === 'login' ? State.user.login : State.user.full_name;
        input.dataset.field = field;
    },

    cancelEdit() {
        document.getElementById('profile-edit-box').classList.add('hidden');
    },

    async saveField() {
        const input = document.getElementById('profile-edit-input');
        const field = input.dataset.field;
        const payload = {};
        payload[field] = input.value.trim();
        try {
            State.user = await API.patch('/api/auth/profile', payload);
            this.renderProfileFields();
            this.cancelEdit();
        } catch (e) { alert(e.message); }
    },

    showChangePassword() {
        document.getElementById('profile-password-box').classList.remove('hidden');
        document.getElementById('profile-edit-box').classList.add('hidden');
    },

    cancelPassword() {
        document.getElementById('profile-password-box').classList.add('hidden');
    },

    async savePassword() {
        const oldP = document.getElementById('pw-old').value;
        const newP = document.getElementById('pw-new').value;
        const newP2 = document.getElementById('pw-new2').value;

        if (newP !== newP2) { alert('Пароли не совпадают'); return; }
        if (newP.length < 6) { alert('Пароль должен быть не короче 6 символов'); return; }

        try {
            await API.post('/api/auth/change-password', {
                old_password: oldP, new_password: newP
            });
            alert('Пароль изменён');
            this.cancelPassword();
            document.getElementById('pw-old').value = '';
            document.getElementById('pw-new').value = '';
            document.getElementById('pw-new2').value = '';
        } catch (e) { alert(e.message); }
    },

    /* ---------- АНКЕТА ---------- */
    renderSurvey(project) {
        const box = document.getElementById('survey-rows');
        box.innerHTML = '';

        const hint = document.createElement('p');
        hint.id = 'survey-hint';
        hint.style.cssText = 'font-size:13px;color:#c0392b;margin-bottom:10px;display:none;';
        box.appendChild(hint);

        const allowed = project.survey_allowed || State.roles;
        const saved = project.survey || [];

        State.roles.filter(r => allowed.includes(r)).forEach((role, i) => {
            const row = document.createElement('div');
            row.className = 'survey-row';
            const savedPriority = saved.indexOf(role) >= 0 ? saved.indexOf(role) + 1 : '';
            row.innerHTML = `<span>${role}</span>
                <input type="number" min="1" max="${allowed.length}" id="pr-${i}" value="${savedPriority}">`;

            const input = row.querySelector('input');
            input.addEventListener('input', () => Student.validate(allowed.length));
            box.appendChild(row);
        });

        this.validate(allowed.length);
    },

    validate(n) {
        const inputs = [...document.querySelectorAll('#survey-rows input')];
        const sendBtn = document.querySelector('[data-page="survey"] .btn.block');
        const hint = document.getElementById('survey-hint');
        const values = inputs.map(i => i.value.trim());

        const seen = {}, dup = {};
        values.filter(v => v).forEach(v => { if (seen[v]) dup[v] = true; seen[v] = true; });

        let error = false;
        inputs.forEach(inp => {
            const v = inp.value.trim();
            const num = parseInt(v);
            const bad = v && (dup[v] || isNaN(num) || num < 1 || num > n);
            inp.style.borderColor = bad ? '#c0392b' : '';
            inp.style.background = bad ? '#fdecea' : '';
            if (bad) error = true;
        });

        if (hint) {
            hint.style.display = error ? 'block' : 'none';
            hint.textContent = `Цифры не должны повторяться. Допустимо 1..${n}.`;
        }

        const allFilled = inputs.every(i => i.value.trim() !== '');
        if (sendBtn) {
            sendBtn.disabled = error || !allFilled;
            sendBtn.style.opacity = (error || !allFilled) ? .5 : 1;
            sendBtn.style.cursor = (error || !allFilled) ? 'not-allowed' : 'pointer';
        }
    },

    async submitSurvey() {
        const inputs = [...document.querySelectorAll('#survey-rows input')];
        const values = inputs.map(i => parseInt(i.value.trim()));

        // Формируем приоритеты на основе доступных ролей
        const allowed = State.project.survey_allowed || State.roles;
        const roles = State.roles.filter(r => allowed.includes(r));

        const priorities = roles
            .map((r, i) => ({ role: r, p: values[i] }))
            .sort((a, b) => a.p - b.p)
            .map(x => x.role);

        try {
            await API.post(`/api/projects/${State.project.id}/survey`, { priorities });
            await this.load();
            Router.page('#student-content', 'waiting');
        } catch (e) { alert(e.message); }
    },

    /* ---------- КОМАНДА ---------- */
    renderTeam(team) {
        document.getElementById('my-role').textContent = team.role;
        const tbody = document.getElementById('my-team-body');
        tbody.innerHTML = '';
        team.members.forEach(m => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${m.full_name}</td><td>${m.group_name || '—'}</td><td>${m.role}</td>`;
            tbody.appendChild(tr);
        });
    }
};