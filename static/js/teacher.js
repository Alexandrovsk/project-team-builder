const Teacher = {
    _resetMailing: true,
    _addedStudentIds: [],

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

        if (page === 'projects') {
            await this.showProjectsList();
            return;
        }

        if (page === 'project-editor' || page === 'approve') {
            if (!State.teacherState) {
                await this.loadProjectState();
            }
            this.renderProjectEditor();
            Router.page('#teacher-content', 'project-editor');
            return;
        }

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
        document.getElementById('t-profile-edit-field').textContent = field === 'login' ? 'логин' : 'ФИО';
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
            await API.post('/api/auth/change-password', { old_password: oldP, new_password: newP });
            alert('Пароль изменён');
            this.cancelPassword();
            document.getElementById('t-pw-old').value = '';
            document.getElementById('t-pw-new').value = '';
            document.getElementById('t-pw-new2').value = '';
        } catch (e) { alert(e.message); }
    },

    /* ============================================================
       ДАШБОРД ПРОЕКТОВ
       ============================================================ */
    async showProjectsList() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
        try {
            State.teacherProjects = await API.get('/api/projects/dashboard');
        } catch (e) { alert('Ошибка загрузки: ' + e.message); return; }

        const yearSelect = document.getElementById('projects-filter-year');
        if (yearSelect) {
            const years = [...new Set(State.teacherProjects.map(p => p.year))].sort((a, b) => b - a);
            yearSelect.innerHTML = '<option value="">Все годы</option>' + years.map(y => `<option value="${y}">${y}</option>`).join('');
        }
        const searchInput = document.getElementById('projects-search');
        if (searchInput) searchInput.value = '';
        const statusFilter = document.getElementById('projects-filter-status');
        if (statusFilter) statusFilter.value = '';

        this.renderProjectsGrid();
        Router.page('#teacher-content', 'projects');
    },

    renderProjectsGrid() {
        const grid = document.getElementById('projects-grid');
        grid.innerHTML = '';
        const q = (document.getElementById('projects-search')?.value || '').toLowerCase();
        const fStatus = document.getElementById('projects-filter-status')?.value || '';
        const fYear = document.getElementById('projects-filter-year')?.value || '';
        const labels = { waiting: 'Ожидание', moderation: 'Модерация', approved: 'Утверждён', finished: 'Завершён' };

        const filtered = (State.teacherProjects || []).filter(p => {
            if (fStatus && p.status !== fStatus) return false;
            if (fYear && String(p.year) !== String(fYear)) return false;
            if (q && !p.title.toLowerCase().includes(q)) return false;
            return true;
        });

        if (!filtered.length) {
            grid.innerHTML = '<p style="color:#888;padding:10px">Проектов по фильтрам не найдено</p>';
            return;
        }

        filtered.forEach(p => {
            const card = document.createElement('div');
            card.className = 'project-card';
            card.dataset.id = p.id;
            card.onclick = (e) => { if (!e.target.classList.contains('member-chip')) Teacher.openProject(p.id); };

            const membersHtml = p.members.map(m => {
                let roleClass = '';
                if (m.role === 'Проект менеджер') roleClass = 'role-manager';
                else if (m.role === 'Аналитик') roleClass = 'role-analyst';
                else if (m.role === 'Разработчик') roleClass = 'role-dev';
                else if (m.role === 'Проектировщик') roleClass = 'role-designer';
                else if (m.role === 'Тестировщик') roleClass = 'role-tester';

                const shortName = m.full_name.split(' ').slice(0, 2).join(' ');
                return `<span class="member-chip ${roleClass}" draggable="true" data-id="${m.id}" title="${m.full_name} · ${m.group_name || ''} · ${m.role}">${shortName}</span>`;
            }).join('');

            card.innerHTML = `
                <div class="project-card-header">
                  <div class="project-card-title">${p.title}</div>
                  <span style="font-size:11px; padding:2px 6px; background:#eee; border-radius:4px;">${labels[p.status] || p.status}</span>
                </div>
                <div class="project-card-meta">${p.semester}-й семестр, ${p.year} · ${p.members.length} чел.</div>
                <div class="project-members">${membersHtml || '<span style="color:#999;font-size:12px">Нет участников. Откройте проект и добавьте.</span>'}</div>
            `;
            grid.appendChild(card);
        });
    },

    async moveStudent(studentId, fromPid, toPid) {
        try {
            await API.post('/api/projects/move_student', {
                student_id: parseInt(studentId), from_project_id: parseInt(fromPid), to_project_id: parseInt(toPid)
            });
            await this.showProjectsList();
        } catch (e) { alert(e.message); }
    },

    showProjectCreateModal() {
        const now = new Date();
        const m = now.getMonth() + 1;
        document.getElementById('new-project-title').value = '';
        document.getElementById('new-project-semester').value = (m >= 2 && m <= 7) ? 2 : 1;
        document.getElementById('new-project-year').value = now.getFullYear();
        document.getElementById('project-create-modal').classList.remove('hidden');
        setTimeout(() => document.getElementById('new-project-title').focus(), 50);
    },

    closeProjectCreateModal() { document.getElementById('project-create-modal').classList.add('hidden'); },

    async createEmptyProject() {
        const title = document.getElementById('new-project-title').value.trim();
        const semester = parseInt(document.getElementById('new-project-semester').value);
        const year = parseInt(document.getElementById('new-project-year').value);
        if (!title) { alert('Введите название'); return; }
        if (!year || year < 2000 || year > 2100) { alert('Некорректный год'); return; }

        try {
            const res = await API.post('/api/projects/create_empty', { title, semester, year });
            this.closeProjectCreateModal();
            State.teacherProjects = await API.get('/api/projects/dashboard');
            this.openProject(res.id);
        } catch (e) { alert(e.message); }
    },

    async openProject(pid) {
        State.currentProjectId = pid;
        try {
            await this.loadProjectState();
            if (!State.students.length) await this.load();
            this.renderProjectEditor();
            Router.page('#teacher-content', 'project-editor');
        } catch (e) { alert(e.message); }
    },

    async loadProjectState() {
        State.teacherState = await API.get(`/api/projects/${State.currentProjectId}/state`);
        if (typeof Notifications !== 'undefined') Notifications.check();
    },

    /* ============================================================
       ОТРИСОВКА ПРОЕКТА (ОДНА КОМАНДА)
       ============================================================ */
    renderProjectEditor() {
        const st = State.teacherState;
        if (!st) return;
        document.getElementById('pe-title').textContent = st.project.title;
        document.getElementById('pe-meta').textContent = `${st.project.semester}-й семестр, ${st.project.year}`;

        // Отрисовка единственной команды
        const tbody = document.getElementById('single-team-body');
        tbody.innerHTML = '';

        if (!st.teams || st.teams.length === 0 || st.teams[0].members.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#888;padding:10px;">Команда пока пуста. Сформируйте её автоматически или добавьте студентов из запаса.</td></tr>';
        } else {
            const team = st.teams[0];
            team.members.forEach(m => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${m.full_name}</td>
                    <td>${m.group_name || '—'}</td>
                    <td><select data-role-for="${m.id}" style="margin:0;padding:4px 8px">${State.roles.map(r => `<option ${r === m.role ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
                    <td><button class="btn danger" style="padding:4px 10px;font-size:12px" onclick="Teacher.removeFromTeam(${m.id})">Убрать</button></td>`;
                tr.querySelector(`[data-role-for="${m.id}"]`).onchange = e => { Teacher.changeRole(m.id, e.target.value); };
                tbody.appendChild(tr);
            });
        }

        // Отрисовка запаса
        const ubox = document.getElementById('unassigned-list');
        ubox.innerHTML = '';
        if (!st.unassigned || st.unassigned.length === 0) {
            ubox.innerHTML = '<p style="padding:10px;color:#888">Все распределены</p>';
        } else {
            st.unassigned.forEach(s => {
                const div = document.createElement('div');
                div.className = 'list-item';
                div.innerHTML = `<span>${s.full_name}<br><small style="color:#888">${s.group_name || '—'} · рейтинг ${s.rating}</small></span><span style="color:var(--accent);font-size:12px">в команду ▸</span>`;
                div.onclick = () => Teacher.assignToTeam(s);
                ubox.appendChild(div);
            });
        }

        // Кнопка архивации (Перенести)
        const btnArchive = document.getElementById('btn-archive-project');
        if (btnArchive) {
            if (st.project.status === 'approved' || st.project.status === 'moderation') {
                btnArchive.style.display = 'inline-block';
            } else {
                btnArchive.style.display = 'none';
            }
        }

        // Загрузка истории
        this.loadProjectHistory(st.project.id);
    },

    /* ============================================================
       ИСТОРИЯ ПРОЕКТА (ПЕРЕНОС)
       ============================================================ */
    openArchiveModal() {
        const now = new Date();
        const currentSem = State.teacherState.project.semester;
        const currentYear = State.teacherState.project.year;

        // Предлагаем следующий семестр и год
        let nextSem = currentSem === 1 ? 2 : 1;
        let nextYear = currentSem === 1 ? currentYear : currentYear + 1;

        document.getElementById('archive-semester').value = nextSem;
        document.getElementById('archive-year').value = nextYear;
        document.getElementById('archive-modal').classList.remove('hidden');
    },

    closeArchiveModal() {
        document.getElementById('archive-modal').classList.add('hidden');
    },

    async confirmArchive() {
        const semester = parseInt(document.getElementById('archive-semester').value);
        const year = parseInt(document.getElementById('archive-year').value);

        if (!year || year < 2000 || year > 2100) { alert('Некорректный год'); return; }

        try {
            await API.post(`/api/projects/${State.currentProjectId}/archive_and_continue`, { semester, year });
            this.closeArchiveModal();
            alert('Проект успешно перенесен в новый семестр!');
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) {
            alert('Ошибка переноса: ' + e.message);
        }
    },

    async loadProjectHistory(pid) {
        try {
            const history = await API.get(`/api/projects/${pid}/history`);
            const block = document.getElementById('project-history-block');
            const list = document.getElementById('history-list');

            if (!history || history.length === 0) {
                block.style.display = 'none';
                return;
            }

            block.style.display = 'block';
            list.innerHTML = history.map(h => `
                <div style="border: 1px solid #ddd; padding: 12px; margin-bottom: 10px; border-radius: 6px; background: white;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                        <strong style="color:#2c3e50;">${h.semester}-й семестр, ${h.year} г.</strong>
                        <span style="color:gray; font-size:12px;">Сохранено: ${h.created_at}</span>
                    </div>
                    <div style="display:flex; flex-wrap:wrap; gap:15px;">
                        ${h.teams.map(t => `
                            <div style="min-width:200px; background:#f4f6f8; padding:8px; border-radius:4px;">
                                <strong style="font-size:13px; color:#333;">${t.name}</strong>
                                <ul style="margin:5px 0 0 15px; padding:0; font-size:12px; color:#555;">
                                    ${t.members.map(m => `<li>${m.full_name} <span style="color:#888;">(${m.role})</span></li>`).join('')}
                                </ul>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `).join('');
        } catch (e) {
            console.error('Ошибка загрузки истории:', e);
        }
    },

    /* ============================================================
       ДОБАВЛЕНИЕ СТУДЕНТОВ И РАБОТА С СОСТАВОМ
       ============================================================ */
    openAddStudentsModal() {
        this._addedStudentIds = [];
        const groupsBox = document.getElementById('add-st-groups');
        const studentsBox = document.getElementById('add-st-students');
        groupsBox.innerHTML = '';
        studentsBox.innerHTML = '<p style="padding:10px;color:#888">Выберите группу</p>';

        State.groups.forEach(g => {
            const div = document.createElement('div');
            div.className = 'list-item';
            div.textContent = g;
            div.onclick = () => {
                groupsBox.querySelectorAll('.list-item').forEach(x => x.classList.remove('active'));
                div.classList.add('active');
                Teacher.renderStudentsForAdd(g);
            };
            groupsBox.appendChild(div);
        });
        document.getElementById('add-students-modal').classList.remove('hidden');
    },

    renderStudentsForAdd(group) {
        const box = document.getElementById('add-st-students');
        box.innerHTML = '';
        const currentIds = new Set((State.teacherState?.allParticipants || []).map(s => s.id));
        const list = State.students.filter(s => s.group_name === group);
        if (!list.length) {
            box.innerHTML = '<p style="padding:10px;color:#888">Нет студентов в этой группе</p>';
            return;
        }
        list.forEach(s => {
            const inProject = currentIds.has(s.id);
            const isSelected = Teacher._addedStudentIds.includes(s.id);
            const div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `<span>${s.full_name}</span><input type="checkbox" ${isSelected ? 'checked' : ''} ${inProject ? 'disabled' : ''}>`;
            if (inProject) {
                div.style.opacity = '0.5';
                const tag = document.createElement('small');
                tag.textContent = ' (уже в проекте)';
                tag.style.color = '#888';
                div.querySelector('span').appendChild(tag);
            }
            div.querySelector('input').onchange = e => {
                if (e.target.checked) {
                    if (!Teacher._addedStudentIds.includes(s.id)) Teacher._addedStudentIds.push(s.id);
                } else {
                    Teacher._addedStudentIds = Teacher._addedStudentIds.filter(id => id !== s.id);
                }
            };
            box.appendChild(div);
        });
    },

    closeAddStudentsModal() {
        document.getElementById('add-students-modal').classList.add('hidden');
        this._addedStudentIds = [];
    },

    async saveAddedStudents() {
        if (!this._addedStudentIds.length) { alert('Не выбрано ни одного студента'); return; }
        try {
            await API.post(`/api/projects/${State.currentProjectId}/add_students`, { studentIds: this._addedStudentIds });
            this.closeAddStudentsModal();
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) { alert(e.message); }
    },

    async runDistribution() {
        if (!State.currentProjectId) return;
        try {
            try {
                await API.post(`/api/projects/${State.currentProjectId}/distribute`, {});
            } catch (err) {
                const msg = String(err.message || '');
                if (msg.includes('уже сформированы') || msg.toLowerCase().includes('already')) {
                    if (!confirm('Команда уже сформирована. Пересобрать? Текущее распределение будет потеряно.')) return;
                    await API.post(`/api/projects/${State.currentProjectId}/distribute?force=1`, {});
                } else { throw err; }
            }
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) { alert(e.message); }
    },

    async assignToTeam(student) {
        const st = State.teacherState;
        if (!st.teams || st.teams.length === 0) {
            alert('Сначала сформируйте команду кнопкой "Сформировать команду"');
            return;
        }
        const team = st.teams[0];
        const role = prompt(`Роль для ${student.full_name}?\nДоступно: ${State.roles.join(', ')}`, 'Разработчик');
        if (!role || !State.roles.includes(role)) return;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/teams/${team.id}/members`, { studentId: student.id, role: role });
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) { alert(e.message); }
    },

    async changeRole(studentId, role) {
        const st = State.teacherState;
        const team = st.teams[0];
        try {
            await API.patch(`/api/projects/${State.currentProjectId}/teams/${team.id}/members/${studentId}`, { role: role });
            await this.loadProjectState();
        } catch (e) { alert(e.message); }
    },

    async removeFromTeam(studentId) {
        const st = State.teacherState;
        const team = st.teams[0];
        try {
            await API.del(`/api/projects/${State.currentProjectId}/teams/${team.id}/members/${studentId}`);
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) { alert(e.message); }
    },

    async approveProject() {
        if (!State.currentProjectId) return;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/approve`, {});
            await this.loadProjectState();
            this.renderProjectEditor();
            alert('Команды утверждены');
        } catch (e) { alert(e.message); }
    },

    exportProject(format) {
        if (!State.currentProjectId) { alert('Проект не выбран'); return; }
        window.open(`/api/projects/${State.currentProjectId}/export?format=${format}`, '_blank');
    }
};