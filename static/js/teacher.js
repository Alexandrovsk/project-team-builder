/* =========================================================
   teacher.js — интерфейс преподавателя
   ========================================================= */
const Teacher = {

    /* ---------- ИНИЦИАЛИЗАЦИЯ ---------- */
    _resetMailing: true,

    async load() {
        State.groups = await API.get('/api/groups');
        State.students = await API.get('/api/students');
    },

    async go(page) {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));

        if (page === 'mailing') {
            // Сбрасываем только при первом заходе (флаг resetMailing)
            if (Teacher._resetMailing) {
                State.selectedGroups = [];
                State.selectedStudents = [];
                State.allowedRoles = {};
                document.getElementById('project-title').value = '';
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

    /* ============================================================
       СОЗДАНИЕ ПРОЕКТА
       ============================================================ */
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
        if (!title) { alert('Введите название проекта'); return; }
        if (!State.selectedStudents.length) { alert('Выберите хотя бы одного студента'); return; }

        try {
            const res = await API.post('/api/projects', {
                title: title,
                studentIds: State.selectedStudents,
                allowedRoles: State.allowedRoles
            });
            State.currentProjectId = res.id;
            this.go('roles');
        } catch (e) { alert(e.message); }
    },

    /* ============================================================
       ОГРАНИЧЕНИЕ РОЛЕЙ
       ============================================================ */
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
        // Вернуться к экрану создания проекта.
        // Выбранные группы и студенты уже сохранены в State,
        // при возврате на mailing они восстановятся в renderGroups/renderStudents.
        this.go('mailing');
    },

    /* ============================================================
       ОЖИДАНИЕ АНКЕТ
       ============================================================ */
    async refreshProgress() {
        if (!State.currentProjectId) { this.go('mailing'); return; }
        try {
            const st = await API.get(`/api/projects/${State.currentProjectId}/state`);
            const el = document.getElementById('surveys-progress');
            if (el) el.textContent = `${st.surveysCount}/${st.studentsCount}`;
        } catch (e) { /* игнорируем */ }
    },

    async runDistribution() {
        if (!State.currentProjectId) return;
        try {
            // Первый запрос без force
            try {
                await API.post(`/api/projects/${State.currentProjectId}/distribute`, {});
            } catch (err) {
                // Если сервер вернул needConfirm — спросим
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

    /* ============================================================
       ПРОСМОТР И РЕДАКТИРОВАНИЕ КОМАНД
       ============================================================ */
    async loadProjectState() {
        State.teacherState = await API.get(`/api/projects/${State.currentProjectId}/state`);
    },

    renderApprove() {
        const st = State.teacherState;
        if (!st) return;

        // Прогресс анкет
        const prog = document.getElementById('surveys-progress');
        if (prog) prog.textContent = `${st.surveysCount}/${st.studentsCount}`;

        // Список команд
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

        // Запас (нераспределённые)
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
        // Покажем выбор команды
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

        // Участники команды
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

        // Доступные из запаса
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

    /* ============================================================
       УТВЕРЖДЕНИЕ И СНЯТИЕ С УТВЕРЖДЕНИЯ
       ============================================================ */
    async approveProject() {
        if (!State.currentProjectId) return;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/approve`, {});
            await this.loadProjectState();
            this.renderProjectView();
            alert('Команды утверждены');
        } catch (e) { alert(e.message); }
    },

    /* ============================================================
       ЭКСПОРТ
       ============================================================ */
    exportProject(format) {
        if (!State.currentProjectId) { alert('Проект не выбран'); return; }
        window.open(`/api/projects/${State.currentProjectId}/export?format=${format}`, '_blank');
    },

    /* ============================================================
       СПИСОК ПРОЕКТОВ
       ============================================================ */
    async showProjectsList() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
        try {
            const projects = await API.get('/api/projects/my');
            Teacher.renderProjectsList(projects);
            Router.page('#teacher-content', 'projects');
        } catch (e) { alert(e.message); }
    },

    renderProjectsList(projects) {
        const box = document.getElementById('projects-list');
        box.innerHTML = '';
        if (!projects.length) {
            box.innerHTML = '<p style="padding:10px;color:#888">У вас пока нет проектов</p>';
            return;
        }
        const labels = {
            waiting: 'Ожидание анкет',
            moderation: 'На модерации',
            approved: 'Утверждён',
            finished: 'Завершён'
        };
        projects.forEach(p => {
            const div = document.createElement('div');
            div.className = 'team-row';
            div.innerHTML = `
        <span><strong>${p.title}</strong>
          <span style="color:#888;margin-left:8px">#${p.id}</span></span>
        <span style="color:var(--accent)">${labels[p.status] || p.status} ▸</span>`;
            div.onclick = () => Teacher.openProject(p.id);
            box.appendChild(div);
        });
    },

    /* ============================================================
       ПРОСМОТР ПРОЕКТА
       ============================================================ */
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
        const labels = {
            waiting: 'Ожидание анкет',
            moderation: 'На модерации',
            approved: 'Утверждён',
            finished: 'Завершён'
        };
        document.getElementById('pv-status').textContent =
            labels[st.project.status] || st.project.status;

        // Команды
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

        // Нераспределённые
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

        // Кнопка утверждения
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

    /* ============================================================
       КНОПКА «РЕДАКТИРОВАТЬ» на карточке проекта
       ============================================================ */
    async editProjectFromView() {
        await this.loadProjectState();
        this.go('approve');
    }
};