const Teacher = {
    _resetMailing: true,

    async load() {
        State.groups = await API.get('/api/groups');
        State.students = await API.get('/api/students');
    },

    async go(page) {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));

        if (page === 'profile') {
            this.renderProfileFields();
            Router.page('#teacher-content', 'profile');
            return;
        }

        if (page === 'mailing') {
            if (Teacher._resetMailing) {
                State.selectedGroups = [];
                State.selectedStudents = [];
                State.allowedRoles = {};
                document.getElementById('project-title').value = '';

                const now = new Date();
                const month = now.getMonth() + 1;
                const defaultSemester = (month >= 2 && month <= 7) ? 2 : 1;
                document.getElementById('project-semester').value = defaultSemester;
                document.getElementById('project-year').value = now.getFullYear();

                Teacher._resetMailing = false;
            }
            this.renderGroups();
            this.renderStudents();
        }
        if (page === 'roles') { this.renderRolesTree(); }
        if (page === 'waiting') { this.refreshProgress(); }
        if (page === 'approve') { await this.loadProjectState(); this.renderApprove(); }
        if (page === 'editor') { this.renderEditor(); }
        if (page === 'projects') { await this.showProjectsList(); return; }

        Router.page('#teacher-content', page);
    },

    /* ---------- ПРОФИЛЬ ---------- */
    renderProfileFields() {
        const u = State.user;
        document.getElementById('t-uid').textContent = u.uid;
        document.getElementById('t-login').textContent = u.login;
        document.getElementById('t-fullname').textContent = u.full_name;
    },

    editField(field) {
        document.getElementById('t-profile-edit-box').classList.remove('hidden');
        document.getElementById('t-profile-password-box').classList.add('hidden');
        document.getElementById('t-profile-edit-field').textContent =
            field === 'login' ? 'логин' : 'ФИО';
        const input = document.getElementById('t-profile-edit-input');
        input.value = field === 'login' ? State.user.login : State.user.full_name;
        input.dataset.field = field;
    },

    cancelEdit() {
        document.getElementById('t-profile-edit-box').classList.add('hidden');
    },

    async saveField() {
        const input = document.getElementById('t-profile-edit-input');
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
        document.getElementById('t-profile-password-box').classList.remove('hidden');
        document.getElementById('t-profile-edit-box').classList.add('hidden');
    },

    cancelPassword() {
        document.getElementById('t-profile-password-box').classList.add('hidden');
    },

    async savePassword() {
        const oldP = document.getElementById('t-pw-old').value;
        const newP = document.getElementById('t-pw-new').value;
        const newP2 = document.getElementById('t-pw-new2').value;

        if (newP !== newP2) { alert('Пароли не совпадают'); return; }
        if (newP.length < 6) { alert('Пароль должен быть не короче 6 символов'); return; }

        try {
            await API.post('/api/auth/change-password', {
                old_password: oldP, new_password: newP
            });
            alert('Пароль изменён');
            this.cancelPassword();
            document.getElementById('t-pw-old').value = '';
            document.getElementById('t-pw-new').value = '';
            document.getElementById('t-pw-new2').value = '';
        } catch (e) { alert(e.message); }
    },

    /* ---------- СОЗДАНИЕ ПРОЕКТА ---------- */
    renderGroups() {
        const box = document.getElementById('groups-list');
        box.innerHTML = '';
        State.groups.forEach(g => {
            const div = document.createElement('div');
            div.className = 'list-item' + (State.selectedGroups.includes(g) ? ' selected' : '');
            div.innerHTML = `<span>${g}</span>
                       <input type="checkbox" ${State.selectedGroups.includes(g) ? 'checked' : ''}>`;
            div.onclick = e => { if (e.target.tagName === 'INPUT') return; Teacher.toggleGroup(g); };
            div.querySelector('input').onchange = () => Teacher.toggleGroup(g);
            box.appendChild(div);
        });
    },

    toggleGroup(g) {
        if (State.selectedGroups.includes(g))
            State.selectedGroups = State.selectedGroups.filter(x => x !== g);
        else State.selectedGroups.push(g);

        State.selectedStudents = State.students
            .filter(s => State.selectedGroups.includes(s.group_name))
            .map(s => s.id);

        this.renderGroups();
        this.renderStudents();
    },

    renderStudents() {
        const box = document.getElementById('students-list');
        box.innerHTML = '';
        const list = State.students.filter(s => State.selectedGroups.includes(s.group_name));
        if (!list.length) {
            box.innerHTML = '<p style="padding:10px;color:#888">Выберите группы слева</p>';
            return;
        }
        list.forEach(s => {
            const div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `<span>${s.full_name}</span>
        <input type="checkbox" ${State.selectedStudents.includes(s.id) ? 'checked' : ''}>`;
            div.querySelector('input').onchange = e => {
                if (e.target.checked) {
                    if (!State.selectedStudents.includes(s.id)) State.selectedStudents.push(s.id);
                } else {
                    State.selectedStudents = State.selectedStudents.filter(id => id !== s.id);
                }
            };
            box.appendChild(div);
        });
    },

    async createProject() {
        const title = document.getElementById('project-title').value.trim();
        const semester = parseInt(document.getElementById('project-semester').value);
        const year = parseInt(document.getElementById('project-year').value);

        if (!title) { alert('Введите название проекта'); return; }
        if (!State.selectedStudents.length) { alert('Выберите хотя бы одного студента'); return; }
        if (!semester || ![1, 2].includes(semester)) { alert('Укажите семестр'); return; }
        if (!year || year < 2000 || year > 2100) { alert('Укажите корректный год'); return; }

        try {
            const res = await API.post('/api/projects', {
                title: title,
                semester: semester,
                year: year,
                studentIds: State.selectedStudents,
                allowedRoles: State.allowedRoles
            });
            State.currentProjectId = res.id;
            this.go('roles');
        } catch (e) { alert(e.message); }
    },

    /* ---------- ОГРАНИЧЕНИЕ РОЛЕЙ ---------- */
    renderRolesTree() {
        const box = document.getElementById('roles-tree');
        box.innerHTML = '';
        State.selectedGroups.forEach(g => {
            const groupStudents = State.students.filter(s =>
                s.group_name === g && State.selectedStudents.includes(s.id));
            if (!groupStudents.length) return;
            const wrap = document.createElement('div');
            wrap.className = 'tree-group';
            wrap.innerHTML = `<strong>${g}</strong>`;
            groupStudents.forEach(s => {
                const div = document.createElement('div');
                div.className = 'tree-student';
                div.textContent = s.full_name;
                div.onclick = () => {
                    box.querySelectorAll('.tree-student').forEach(x => x.classList.remove('active'));
                    div.classList.add('active');
                    Teacher.showRoleCheckboxes(s);
                };
                wrap.appendChild(div);
            });
            box.appendChild(wrap);
        });
    },

    showRoleCheckboxes(student) {
        document.getElementById('roles-student-name').textContent = student.full_name;
        const box = document.getElementById('roles-checkboxes');
        box.innerHTML = '';
        const allowed = State.allowedRoles[student.id] || State.roles;
        State.roles.forEach(role => {
            const label = document.createElement('label');
            label.style.cssText = 'display:block;margin-bottom:8px;';
            label.innerHTML = `<input type="checkbox" ${allowed.includes(role) ? 'checked' : ''}> ${role}`;
            label.querySelector('input').onchange = e => {
                if (!State.allowedRoles[student.id]) State.allowedRoles[student.id] = [...State.roles];
                if (e.target.checked) {
                    if (!State.allowedRoles[student.id].includes(role))
                        State.allowedRoles[student.id].push(role);
                } else {
                    State.allowedRoles[student.id] = State.allowedRoles[student.id].filter(r => r !== role);
                }
            };
            box.appendChild(label);
        });
    },

    async finalizeProject() {
        this.go('waiting');
    },

    async backToMailing() {
        this.go('mailing');
    },

    /* ---------- ОЖИДАНИЕ ---------- */
    async refreshProgress() {
        if (!State.currentProjectId) { this.go('mailing'); return; }
        try {
            const st = await API.get(`/api/projects/${State.currentProjectId}/state`);
            const el = document.getElementById('surveys-progress');
            if (el) el.textContent = `${st.surveysCount}/${st.studentsCount}`;
            const el2 = document.getElementById('surveys-progress-approve');
            if (el2) el2.textContent = `${st.surveysCount}/${st.studentsCount}`;
            checkNotifications();
        } catch (e) { /* игнорируем */ }
    },

    async runDistribution() {
        if (!State.currentProjectId) return;
        try {
            try {
                await API.post(`/api/projects/${State.currentProjectId}/distribute`, {});
            } catch (err) {
                const msg = String(err.message || '');
                if (msg.includes('уже сформированы') || msg.toLowerCase().includes('already')) {
                    if (!confirm('Команды уже есть. Пересобрать их автоматически? Текущее распределение будет потеряно.')) {
                        return;
                    }
                    await API.post(`/api/projects/${State.currentProjectId}/distribute?force=1`, {});
                } else {
                    throw err;
                }
            }
            this.go('approve');
        } catch (e) { alert(e.message); }
    },

    /* ---------- УТВЕРЖДЕНИЕ КОМАНД ---------- */
    async loadProjectState() {
        State.teacherState = await API.get(`/api/projects/${State.currentProjectId}/state`);
        checkNotifications(); // после захода в проект непрочитанные анкеты сбрасываются
    },

    renderApprove() {
        const st = State.teacherState;
        if (!st) return;

        const prog = document.getElementById('surveys-progress-approve');
        if (prog) prog.textContent = `${st.surveysCount}/${st.studentsCount}`;

        const tbox = document.getElementById('teams-approve');
        tbox.innerHTML = '';
        if (!st.teams.length) {
            tbox.innerHTML = '<p style="padding:10px;color:#888">Команд пока нет. Сформируйте автоматически или создайте вручную.</p>';
        } else {
            st.teams.forEach((t, i) => {
                const div = document.createElement('div');
                div.className = 'team-row';
                div.innerHTML = `<span><strong>${t.name}</strong></span>
                         <span style="color:#888">${t.members.length} чел. ▸</span>`;
                div.onclick = () => Teacher.openEditor(i);
                tbox.appendChild(div);
            });
        }

        const ubox = document.getElementById('unassigned-list');
        ubox.innerHTML = '';
        if (!st.unassigned.length) {
            ubox.innerHTML = '<p style="padding:10px;color:#888">Все распределены</p>';
        } else {
            st.unassigned.forEach(s => {
                const div = document.createElement('div');
                div.className = 'list-item';
                div.innerHTML = `<span>${s.full_name}<br>
                         <small style="color:#888">${s.group_name || '—'} · рейтинг ${s.rating}</small></span>
                         <span style="color:var(--accent);font-size:12px">в команду ▸</span>`;
                div.onclick = () => Teacher.assignToTeam(s);
                ubox.appendChild(div);
            });
        }
    },

    async createEmptyTeam() {
        if (!State.currentProjectId) return;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/teams`, {});
            await this.loadProjectState();
            this.renderApprove();
        } catch (e) { alert(e.message); }
    },

    async assignToTeam(student) {
        const st = State.teacherState;
        if (!st.teams.length) {
            alert('Сначала создайте хотя бы одну команду');
            return;
        }
        const names = st.teams.map((t, i) => `${i + 1}. ${t.name}`).join('\n');
        const choice = prompt(`В какую команду добавить ${student.full_name}?\nВведите номер:\n${names}`);
        const idx = parseInt(choice) - 1;
        if (isNaN(idx) || idx < 0 || idx >= st.teams.length) return;

        const team = st.teams[idx];
        const role = prompt(
            `Роль для ${student.full_name}?\nДоступно: ${State.roles.join(', ')}`,
            'Разработчик'
        );
        if (!role || !State.roles.includes(role)) return;

        try {
            await API.post(`/api/projects/${State.currentProjectId}/teams/${team.id}/members`, {
                studentId: student.id,
                role: role
            });
            await this.loadProjectState();
            this.renderApprove();
        } catch (e) { alert(e.message); }
    },

    openEditor(i) {
        State.currentTeamIndex = i;
        this.go('editor');
    },

    renderEditor() {
        const st = State.teacherState;
        if (!st || !st.teams[State.currentTeamIndex]) { this.go('approve'); return; }
        const team = st.teams[State.currentTeamIndex];

        document.getElementById('editor-team-name').textContent = team.name;

        const tbody = document.getElementById('editor-team-body');
        tbody.innerHTML = '';
        team.members.forEach(m => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
        <td>${m.full_name}</td>
        <td>${m.group_name || '—'}</td>
        <td>
          <select data-role-for="${m.id}" style="margin:0;padding:4px 8px">
            ${State.roles.map(r => `<option ${r === m.role ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </td>
        <td>
          <button class="btn danger" style="padding:4px 10px;font-size:12px"
                  onclick="Teacher.removeFromTeam(${m.id})">Убрать</button>
        </td>`;
            tr.querySelector(`[data-role-for="${m.id}"]`).onchange = e => {
                Teacher.changeRole(m.id, e.target.value);
            };
            tbody.appendChild(tr);
        });

        const avail = document.getElementById('editor-available');
        avail.innerHTML = '';
        if (!st.unassigned.length) {
            avail.innerHTML = '<p style="color:#888">В запасе никого нет</p>';
        } else {
            st.unassigned.forEach(s => {
                const div = document.createElement('div');
                div.className = 'list-item';
                div.innerHTML = `<span>${s.full_name} <small style="color:#888">(${s.group_name || '—'})</small></span>
                         <span style="color:var(--accent);font-size:12px">добавить ▸</span>`;
                div.onclick = () => Teacher.addToCurrentTeam(s);
                avail.appendChild(div);
            });
        }
    },

    async changeRole(studentId, role) {
        const st = State.teacherState;
        const team = st.teams[State.currentTeamIndex];
        try {
            await API.patch(
                `/api/projects/${State.currentProjectId}/teams/${team.id}/members/${studentId}`,
                { role: role }
            );
            await this.loadProjectState();
        } catch (e) { alert(e.message); }
    },

    async removeFromTeam(studentId) {
        const st = State.teacherState;
        const team = st.teams[State.currentTeamIndex];
        try {
            await API.del(
                `/api/projects/${State.currentProjectId}/teams/${team.id}/members/${studentId}`
            );
            await this.loadProjectState();
            this.renderEditor();
        } catch (e) { alert(e.message); }
    },

    async addToCurrentTeam(student) {
        const st = State.teacherState;
        const team = st.teams[State.currentTeamIndex];
        const role = prompt(
            `Роль для ${student.full_name}?\nДоступно: ${State.roles.join(', ')}`,
            'Разработчик'
        );
        if (!role || !State.roles.includes(role)) return;

        try {
            await API.post(`/api/projects/${State.currentProjectId}/teams/${team.id}/members`, {
                studentId: student.id,
                role: role
            });
            await this.loadProjectState();
            this.renderEditor();
        } catch (e) { alert(e.message); }
    },

    async deleteCurrentTeam() {
        if (!confirm('Удалить команду? Все её участники вернутся в запас.')) return;
        const st = State.teacherState;
        const team = st.teams[State.currentTeamIndex];
        try {
            await API.del(`/api/projects/${State.currentProjectId}/teams/${team.id}`);
            await this.loadProjectState();
            this.go('approve');
        } catch (e) { alert(e.message); }
    },

    async approveProject() {
        if (!State.currentProjectId) return;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/approve`, {});
            await this.loadProjectState();
            this.renderProjectView();
            alert('Команды утверждены');
        } catch (e) { alert(e.message); }
    },

    exportProject(format) {
        if (!State.currentProjectId) { alert('Проект не выбран'); return; }
        window.open(`/api/projects/${State.currentProjectId}/export?format=${format}`, '_blank');
    },

    /* ---------- СПИСОК ПРОЕКТОВ ---------- */
    async showProjectsList() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));

        try {
            State.teacherProjects = await API.get('/api/projects/my');
        } catch (e) { alert(e.message); return; }

        this.renderProjectsList();
        Router.page('#teacher-content', 'projects');
    },

    renderProjectsList(projects) {
        if (projects) State.teacherProjects = projects;

        const all = State.teacherProjects || [];
        const box = document.getElementById('projects-list');
        box.innerHTML = '';

        const yearSelect = document.getElementById('projects-filter-year');
        if (yearSelect) {
            const current = yearSelect.value;
            const years = [...new Set(all.map(p => p.year).filter(Boolean))].sort((a, b) => b - a);
            yearSelect.innerHTML = '<option value="">Все</option>' +
                years.map(y => `<option value="${y}">${y}</option>`).join('');
            if (current && years.includes(parseInt(current))) yearSelect.value = current;
        }

        if (!all.length) {
            box.innerHTML = '<p style="padding:10px;color:#888">У вас пока нет проектов</p>';
            return;
        }

        const q = (document.getElementById('projects-search')?.value || '').trim().toLowerCase();
        const fStatus = document.getElementById('projects-filter-status')?.value || '';
        const fYear = document.getElementById('projects-filter-year')?.value || '';
        const fSem = document.getElementById('projects-filter-semester')?.value || '';

        const labels = {
            waiting: 'Ожидание анкет',
            moderation: 'На модерации',
            approved: 'Утверждён',
            finished: 'Завершён'
        };

        const filtered = all.filter(p => {
            if (fStatus && p.status !== fStatus) return false;
            if (fYear && String(p.year) !== String(fYear)) return false;
            if (fSem && String(p.semester) !== String(fSem)) return false;
            if (q) {
                const hay = `${p.title} ${p.id}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!filtered.length) {
            box.innerHTML = '<p style="padding:10px;color:#888">По фильтрам ничего не найдено</p>';
            return;
        }

        filtered.forEach(p => {
            const div = document.createElement('div');
            div.className = 'team-row';
            const meta = `${p.semester}-й семестр, ${p.year}`;
            div.innerHTML = `
        <span><strong>${p.title}</strong>
          <span style="color:#888;margin-left:8px">#${p.id}</span>
          <br><small style="color:#888">${meta}</small></span>
        <span style="color:var(--accent)">${labels[p.status] || p.status} ▸</span>`;
            div.onclick = () => Teacher.openProject(p.id);
            box.appendChild(div);
        });
    },

    /* ---------- ПРОСМОТР ПРОЕКТА ---------- */
    async openProject(pid) {
        State.currentProjectId = pid;
        try {
            await Teacher.loadProjectState();
            Teacher.renderProjectView();
            Router.page('#teacher-content', 'project-view');
        } catch (e) { alert(e.message); }
    },

    renderProjectView() {
        const st = State.teacherState;
        if (!st) return;

        document.getElementById('pv-title').textContent = st.project.title;

        const metaEl = document.getElementById('pv-meta');
        if (metaEl) {
            metaEl.textContent = `${st.project.semester}-й семестр, ${st.project.year}`;
        }

        const labels = {
            waiting: 'Ожидание анкет',
            moderation: 'На модерации',
            approved: 'Утверждён',
            finished: 'Завершён'
        };
        document.getElementById('pv-status').textContent =
            labels[st.project.status] || st.project.status;

        const tbox = document.getElementById('pv-teams');
        tbox.innerHTML = '';
        if (!st.teams.length) {
            tbox.innerHTML = '<p style="color:#888">Команды ещё не сформированы</p>';
        } else {
            st.teams.forEach((t, i) => {
                const div = document.createElement('div');
                div.className = 'team-row';
                div.innerHTML = `<span>${t.name}</span>
                         <span style="color:#888">${t.members.length} чел. ▸</span>`;
                div.onclick = () => {
                    State.currentTeamIndex = i;
                    Teacher.renderEditor();
                    Router.page('#teacher-content', 'editor');
                };
                tbox.appendChild(div);
            });
        }

        const ubox = document.getElementById('pv-unassigned');
        ubox.innerHTML = '';
        if (!st.unassigned.length) {
            ubox.innerHTML = '<p style="color:#888">Все распределены</p>';
        } else {
            st.unassigned.forEach(s => {
                const div = document.createElement('div');
                div.className = 'list-item';
                div.textContent = s.full_name;
                ubox.appendChild(div);
            });
        }

        const btn = document.getElementById('pv-approve-btn');
        if (st.project.status === 'approved' || st.project.status === 'finished') {
            btn.textContent = 'Проект утверждён';
            btn.disabled = true;
            btn.style.opacity = 0.6;
            btn.style.cursor = 'not-allowed';
        } else {
            btn.textContent = 'Утвердить команды';
            btn.disabled = false;
            btn.style.opacity = 1;
            btn.style.cursor = 'pointer';
        }
    },

    async editProjectFromView() {
        await this.loadProjectState();
        this.go('approve');
    }
};