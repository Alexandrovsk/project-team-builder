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

        if (section === 'projects-list') {
            await this.loadProjectsHistory();
            Router.page('#student-content', 'projects-list');
            return;
        }

        if (section === 'project') {
            await this.load();
            const p = State.project;
            if (!p) {
                Router.page('#student-content', 'waiting');
                return;
            }

            if (!p.survey) {
                this.renderSurvey(p);
                Router.page('#student-content', 'survey');
                return;
            }

            if (!p.myTeam) {
                Router.page('#student-content', 'waiting');
                return;
            }

            this.renderTeam(p);
            Router.page('#student-content', 'team');
            return;
        }
    },

    /* ---------- КОПИРОВАНИЕ КОНТАКТОВ (в профиле одногруппника) ---------- */
    copyContact(el) {
        const value = el.dataset.value || el.textContent;
        const done = () => {
            const original = el.dataset.label || el.textContent;
            el.textContent = 'Скопировано';
            setTimeout(() => { el.textContent = original; }, 1200);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(value).then(done).catch(() => this._fallbackCopy(value, done));
        } else {
            this._fallbackCopy(value, done);
        }
    },

    _fallbackCopy(value, done) {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { alert('Не удалось скопировать: ' + value); }
        document.body.removeChild(ta);
    },

    /* ---------- ИСТОРИЯ ПРОЕКТОВ ---------- */
    async loadProjectsHistory() {
        try {
            const list = await API.get('/api/projects/my/history');
            const container = document.getElementById('student-projects-list');

            if (!list || list.length === 0) {
                container.innerHTML = '<p style="color:#888; padding:10px;">Вы пока не участвовали ни в одном проекте.</p>';
                return;
            }

            const labels = { waiting: 'Ожидание', moderation: 'Модерация', approved: 'Утверждён', finished: 'Завершён' };

            container.innerHTML = list.map(p => {
                const isCurrent = State.project && State.project.id === p.id;
                const borderStyle = isCurrent ? 'border-left: 4px solid #2c5aa0;' : 'border-left: 4px solid #ccc;';

                let teamHtml = '<span style="color:#999; font-size:12px;">Команда ещё не сформирована</span>';
                if (p.myTeam) {
                    teamHtml = p.myTeam.members.map(m => {
                        const isSelf = State.user && m.id === State.user.id;
                        const nameHtml = isSelf
                            ? `<strong>${m.full_name}</strong>`
                            : `<a href="#" style="color:var(--accent);" onclick="Student.openTeammateProfileFromHistory(${m.id}, ${p.id}); return false;">${m.full_name}</a>`;
                        const action = isSelf
                            ? '<span style="color:#aaa; font-size:12px;">Это вы</span>'
                            : `<button class="btn secondary btn-sm" onclick="Student.openTeammateProfileFromHistory(${m.id}, ${p.id})">Открыть профиль</button>`;

                        return `<li style="margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
                            <span>${nameHtml} <span style="color:#888;">(${m.role})</span></span>
                            ${action}
                        </li>`;
                    }).join('');
                }

                return `
                    <div style="border: 1px solid #ddd; ${borderStyle} padding: 15px; margin-bottom: 15px; border-radius: 6px; background: white;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px;">
                            <div>
                                <h4 style="margin:0; color:#2c3e50;">${p.title}</h4>
                                <div style="color:#666; font-size:13px; margin-top:3px;">${p.semester}-й семестр, ${p.year}</div>
                            </div>
                            <span style="font-size:11px; padding:3px 8px; background:#eee; border-radius:4px;">${labels[p.status] || p.status}</span>
                        </div>
                        <div style="background:#f4f6f8; padding:10px; border-radius:4px;">
                            <strong style="font-size:13px; color:#333;">${p.myTeam ? 'Ваша команда (Роль: ' + p.myTeam.role + ')' : 'Состав'}</strong>
                            <ul style="margin:5px 0 0 15px; padding:0; font-size:13px; color:#555; list-style:none;">
                                ${teamHtml}
                            </ul>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (e) {
            console.error(e);
            alert('Ошибка загрузки истории проектов: ' + e.message);
        }
    },

    /* ---------- ПРОФИЛЬ ---------- */
    renderProfileFields() {
        const u = State.user;
        document.getElementById('p-login').textContent = u.login;
        document.getElementById('p-fullname').textContent = u.full_name;
        document.getElementById('p-group').textContent = u.group_name || '—';
        document.getElementById('p-rating').textContent = u.rating || '—';

        document.getElementById('p-contact-phone').value = u.contact_phone || '';
        document.getElementById('p-contact-email').value = u.contact_email || '';
        document.getElementById('p-contact-social').value = u.contact_social || '';

        const avatar = document.getElementById('student-avatar');
        if (avatar) avatar.textContent = (u.full_name || '?').charAt(0).toUpperCase();
    },

    async saveContact(field, inputId) {
        const val = document.getElementById(inputId).value.trim();
        const payload = {};
        payload[field] = val;

        try {
            State.user = await API.patch('/api/auth/profile', payload);
            alert('Контакт сохранен!');
        } catch (e) { alert(e.message); }
    },

    editField(field) {
        document.getElementById('profile-edit-box').classList.remove('hidden');
        document.getElementById('profile-password-box').classList.add('hidden');
        document.getElementById('profile-edit-field').textContent = 'логин';
        const input = document.getElementById('profile-edit-input');
        input.value = State.user.login;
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
    renderTeam(project) {
        document.getElementById('my-project-title').textContent = project.title;
        document.getElementById('my-project-meta').textContent = `${project.semester}-й семестр, ${project.year} г.`;

        document.getElementById('my-role').textContent = project.myTeam.role;
        const tbody = document.getElementById('my-team-body');
        tbody.innerHTML = '';
        project.myTeam.members.forEach(m => {
            const isSelf = State.user && m.id === State.user.id;
            const nameHtml = isSelf
                ? `<strong>${m.full_name}</strong>`
                : `<a href="#" style="color:var(--accent);" onclick="Student.openTeammateProfile(${m.id}); return false;">${m.full_name}</a>`;
            const action = isSelf
                ? '<span style="color:#aaa; font-size:12px;">Это вы</span>'
                : `<button class="btn secondary btn-sm" onclick="Student.openTeammateProfile(${m.id})">Открыть профиль</button>`;

            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${nameHtml}</td><td>${m.group_name || '—'}</td><td>${m.role}</td><td>${action}</td>`;
            tbody.appendChild(tr);
        });
    },

    /* ---------- ПРОФИЛЬ ОДНОГРУППНИКА ---------- */
    async openTeammateProfile(memberId) {
        const project = State.project;
        if (!project || !project.myTeam || !project.myTeam.members) {
            alert('Данные команды недоступны');
            return;
        }
        const member = project.myTeam.members.find(m => m.id === memberId);
        if (!member) {
            alert('Этот студент не в вашей команде');
            return;
        }
        await this._showTeammateProfile(member);
    },

    async openTeammateProfileFromHistory(memberId, projectId) {
        let member = null;

        if (State.project && State.project.id === projectId && State.project.myTeam) {
            member = (State.project.myTeam.members || []).find(m => m.id === memberId);
        }

        if (!member) {
            try {
                const list = await API.get('/api/projects/my/history');
                const proj = (list || []).find(p => p.id === projectId);
                if (proj && proj.myTeam) {
                    member = (proj.myTeam.members || []).find(m => m.id === memberId);
                }
            } catch (e) { /* ignore */ }
        }

        if (!member) {
            alert('Не удалось найти участника');
            return;
        }
        await this._showTeammateProfile(member);
    },

    async _showTeammateProfile(member) {
        document.getElementById('tm-title').textContent = member.full_name;
        document.getElementById('tm-meta').textContent = `${member.group_name || '—'} · роль: ${member.role}`;

        const body = document.getElementById('tm-body');
        body.innerHTML = '<p style="color:#888;padding:10px">Загрузка...</p>';
        document.getElementById('teammate-profile-modal').classList.remove('hidden');

        let data = null;
        try {
            data = await API.get(`/api/students/${member.id}/profile`);
        } catch (e) {
            data = null;
        }

        const s = (data && data.student) || {
            full_name: member.full_name,
            group_name: member.group_name,
            rating: null,
            contact_phone: member.contact_phone,
            contact_email: member.contact_email,
            contact_social: member.contact_social
        };

        const contacts = [];
        if (s.contact_phone) contacts.push(`<div><strong>Телефон:</strong> <span class="contact-link" data-value="${s.contact_phone}" onclick="Student.copyContact(this)">${s.contact_phone}</span></div>`);
        if (s.contact_email) contacts.push(`<div><strong>Почта:</strong> <span class="contact-link" data-value="${s.contact_email}" onclick="Student.copyContact(this)">${s.contact_email}</span></div>`);
        if (s.contact_social) contacts.push(`<div><strong>Соцсеть:</strong> <span class="contact-link" data-value="${s.contact_social}" onclick="Student.copyContact(this)">${s.contact_social}</span></div>`);
        if (!contacts.length) contacts.push('<div style="color:#888">Контакты не указаны</div>');

        body.innerHTML = `
            <div class="card" style="margin-bottom:0;">
                <div style="font-size:14px; line-height:1.7;">
                    <div><strong>ФИО:</strong> ${s.full_name}</div>
                    <div><strong>Группа:</strong> ${s.group_name || '—'}</div>
                    <div><strong>Рейтинг:</strong> ${s.rating ?? '—'}</div>
                    <div><strong>Роль в команде:</strong> ${member.role}</div>
                    <div style="margin-top:8px;">${contacts.join('')}</div>
                </div>
            </div>
        `;
    },

    closeTeammateProfile() {
        document.getElementById('teammate-profile-modal').classList.add('hidden');
    }
};