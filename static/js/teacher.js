const Teacher = {
    _resetMailing: true,
    _addedStudentIds: [],
    _pendingConflictIds: [],
    _lastConflictList: [],
    _studentsPage: 1,
    _studentsPageSize: 10,
    _tooltipEl: null,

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
        document.getElementById('t-login').textContent = u.login;
        document.getElementById('t-fullname').textContent = u.full_name;

        const avatar = document.getElementById('teacher-avatar');
        if (avatar) avatar.textContent = (u.full_name || '?').charAt(0).toUpperCase();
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
       ПОДСКАЗКА ДЛЯ ЧИПОВ СТУДЕНТОВ
       ============================================================ */
    _ensureTooltip() {
        if (!this._tooltipEl) {
            this._tooltipEl = document.getElementById('member-tooltip');
        }
        return this._tooltipEl;
    },

    showMemberTooltip(ev, data) {
        const el = this._ensureTooltip();
        if (!el) return;

        const lines = [];
        if (data.full_name) lines.push(`<div class="tt-name">${data.full_name}</div>`);
        if (data.group_name) lines.push(`<div class="tt-row"><span>Группа:</span> ${data.group_name}</div>`);
        if (data.role) lines.push(`<div class="tt-row"><span>Роль:</span> ${data.role}</div>`);
        if (data.rating !== undefined && data.rating !== null) lines.push(`<div class="tt-row"><span>Рейтинг:</span> ${data.rating}</div>`);
        if (data.contact_phone) lines.push(`<div class="tt-row"><span>Телефон:</span> ${data.contact_phone}</div>`);
        if (data.contact_email) lines.push(`<div class="tt-row"><span>Почта:</span> ${data.contact_email}</div>`);

        el.innerHTML = lines.join('');
        el.classList.remove('hidden');

        const pad = 12;
        const rect = el.getBoundingClientRect();
        let x = ev.clientX + pad;
        let y = ev.clientY + pad;
        if (x + rect.width > window.innerWidth - 8) x = window.innerWidth - rect.width - 8;
        if (y + rect.height > window.innerHeight - 8) y = ev.clientY - rect.height - pad;

        el.style.left = x + 'px';
        el.style.top = y + 'px';
    },

    hideMemberTooltip() {
        const el = this._ensureTooltip();
        if (el) el.classList.add('hidden');
    },

    _chipHtml(m) {
        let roleClass = '';
        if (m.role === 'Проект менеджер') roleClass = 'role-manager';
        else if (m.role === 'Аналитик') roleClass = 'role-analyst';
        else if (m.role === 'Разработчик') roleClass = 'role-dev';
        else if (m.role === 'Проектировщик') roleClass = 'role-designer';
        else if (m.role === 'Тестировщик') roleClass = 'role-tester';

        const shortName = (m.full_name || '').split(' ').slice(0, 2).join(' ');
        return `<span class="member-chip ${roleClass}" draggable="true" data-id="${m.id}"
                data-fullname="${m.full_name || ''}" data-group="${m.group_name || ''}"
                data-role="${m.role || ''}" data-rating="${m.rating ?? ''}"
                data-phone="${m.contact_phone || ''}" data-email="${m.contact_email || ''}">${shortName}</span>`;
    },

    bindChipTooltips(container) {
        if (!container) return;
        container.querySelectorAll('.member-chip').forEach(chip => {
            chip.addEventListener('mouseenter', (ev) => {
                Teacher.showMemberTooltip(ev, {
                    full_name: chip.dataset.fullname,
                    group_name: chip.dataset.group,
                    role: chip.dataset.role,
                    rating: chip.dataset.rating,
                    contact_phone: chip.dataset.phone,
                    contact_email: chip.dataset.email
                });
            });
            chip.addEventListener('mousemove', (ev) => {
                Teacher.showMemberTooltip(ev, {
                    full_name: chip.dataset.fullname,
                    group_name: chip.dataset.group,
                    role: chip.dataset.role,
                    rating: chip.dataset.rating,
                    contact_phone: chip.dataset.phone,
                    contact_email: chip.dataset.email
                });
            });
            chip.addEventListener('mouseleave', () => Teacher.hideMemberTooltip());
        });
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

        const semesterSelect = document.getElementById('projects-filter-semester');
        if (semesterSelect) {
            const sems = [...new Set(State.teacherProjects.map(p => p.semester))].sort((a, b) => a - b);
            semesterSelect.innerHTML = '<option value="">Все семестры</option>' + sems.map(s => `<option value="${s}">${s} семестр</option>`).join('');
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
        const fSemester = document.getElementById('projects-filter-semester')?.value || '';
        const fYear = document.getElementById('projects-filter-year')?.value || '';
        const labels = { waiting: 'Ожидание', moderation: 'Модерация', approved: 'Утверждён', finished: 'Завершён' };

        const filtered = (State.teacherProjects || []).filter(p => {
            if (fStatus && p.status !== fStatus) return false;
            if (fSemester && String(p.semester) !== String(fSemester)) return false;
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
            card.onclick = (e) => {
                if (e.target.classList.contains('member-chip')) {
                    const sid = e.target.dataset.id;
                    if (sid) Teacher.openStudentProfile(parseInt(sid));
                    return;
                }
                Teacher.openProject(p.id);
            };

            const membersHtml = p.members.map(m => this._chipHtml(m)).join('');

            card.innerHTML = `
                <div class="project-card-header">
                  <div class="project-card-title">${p.title}</div>
                  <span style="font-size:11px; padding:2px 6px; background:#eee; border-radius:4px;">${labels[p.status] || p.status}</span>
                </div>
                <div class="project-card-meta">${p.semester}-й семестр, ${p.year} · ${p.members.length} чел.</div>
                <div class="project-members">${membersHtml || '<span style="color:#999;font-size:12px">Нет участников. Откройте проект и добавьте.</span>'}</div>
            `;
            grid.appendChild(card);
            this.bindChipTooltips(card);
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
       ПРОФИЛИ СТУДЕНТОВ (СПРАВОЧНИК) + ПАГИНАЦИЯ
       ============================================================ */
    async showStudentsDirectory() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
        if (!State.students.length) {
            try { await this.load(); } catch (e) { alert(e.message); return; }
        }
        const search = document.getElementById('students-search');
        if (search) search.value = '';
        this._studentsPage = 1;
        this.renderStudentsDirectory();
        Router.page('#teacher-content', 'students-directory');
    },

    onStudentsSearch() {
        this._studentsPage = 1;
        this.renderStudentsDirectory();
    },

    goStudentsPage(p) {
        this._studentsPage = p;
        this.renderStudentsDirectory();
    },

    _renderStudentsPagination(total, page) {
        const container = document.getElementById('students-directory-pagination');
        if (!container) return;
        const pages = Math.max(1, Math.ceil(total / this._studentsPageSize));
        if (pages <= 1) {
            container.innerHTML = '';
            return;
        }
        const btn = (label, p, disabled, active) =>
            `<button class="page-btn ${active ? 'active' : ''}" ${disabled ? 'disabled' : ''}
                onclick="Teacher.goStudentsPage(${p})">${label}</button>`;

        let html = btn('←', page - 1, page <= 1, false);
        for (let p = 1; p <= pages; p++) {
            html += btn(p, p, false, p === page);
        }
        html += btn('→', page + 1, page >= pages, false);
        container.innerHTML = html;
    },

    renderStudentsDirectory() {
        const tbody = document.getElementById('students-directory-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        const q = (document.getElementById('students-search')?.value || '').trim().toLowerCase();
        const list = (State.students || []).filter(s => {
            if (!q) return true;
            return s.full_name.toLowerCase().includes(q)
                || (s.group_name || '').toLowerCase().includes(q);
        });

        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#888">Никого не найдено</td></tr>';
            this._renderStudentsPagination(0, 1);
            return;
        }

        const pages = Math.max(1, Math.ceil(list.length / this._studentsPageSize));
        if (this._studentsPage > pages) this._studentsPage = pages;
        const start = (this._studentsPage - 1) * this._studentsPageSize;
        const slice = list.slice(start, start + this._studentsPageSize);

        slice.forEach(s => {
            const tr = document.createElement('tr');
            tr.style.cursor = 'pointer';
            tr.innerHTML = `
                <td><a href="#" style="color:var(--accent);" onclick="Teacher.openStudentProfile(${s.id}); return false;">${s.full_name}</a></td>
                <td>${s.group_name || '—'}</td>
                <td>${s.rating ?? '—'}</td>
                <td><button class="btn" style="padding:4px 10px;font-size:12px"
                        onclick="Teacher.openStudentProfile(${s.id})">Профиль</button></td>
            `;
            tbody.appendChild(tr);
        });

        this._renderStudentsPagination(list.length, this._studentsPage);
    },

    async openStudentProfile(studentId) {
        const student = (State.students || []).find(s => s.id === studentId);
        const title = document.getElementById('sp-title');
        const meta = document.getElementById('sp-meta');
        const body = document.getElementById('sp-body');

        title.textContent = student ? student.full_name : 'Студент #' + studentId;
        meta.textContent = student
            ? `${student.group_name || '—'} · рейтинг ${student.rating ?? '—'}`
            : '';

        body.innerHTML = '<p style="color:#888;padding:10px">Загрузка...</p>';
        document.getElementById('student-profile-modal').classList.remove('hidden');

        let data = null;
        try {
            data = await API.get(`/api/students/${studentId}/profile`);
        } catch (e) {
            data = null;
        }

        const s = data && data.student ? data.student : student;
        if (!s) {
            body.innerHTML = '<p style="color:#888;padding:10px">Не удалось загрузить профиль.</p>';
            return;
        }

        const contacts = [];
        if (s.contact_phone) contacts.push(`<div><strong>Телефон:</strong> <a href="tel:${s.contact_phone}" class="inline-link" style="margin-left:0;">${s.contact_phone}</a></div>`);
        if (s.contact_email) contacts.push(`<div><strong>Почта:</strong> <a href="mailto:${s.contact_email}" class="inline-link" style="margin-left:0;">${s.contact_email}</a></div>`);
        if (s.contact_social) {
            const url = s.contact_social.startsWith('http') ? s.contact_social : 'https://' + s.contact_social;
            contacts.push(`<div><strong>Соцсеть:</strong> <a href="${url}" target="_blank" class="inline-link" style="margin-left:0;">${s.contact_social}</a></div>`);
        }
        if (!contacts.length) contacts.push('<div style="color:#888">Контакты не указаны</div>');

        const history = (data && data.history) || [];
        const historyHtml = history.length
            ? history.map(p => {
                const labels = { waiting: 'Ожидание', moderation: 'Модерация', approved: 'Утверждён', finished: 'Завершён' };
                const members = (p.myTeam && p.myTeam.members) || [];
                return `
                    <div style="border:1px solid #e5e5e5; border-radius:6px; padding:10px; margin-bottom:8px; background:#f9fafb;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <div>
                                <strong>${p.title}</strong>
                                <div class="muted-text">${p.semester}-й семестр, ${p.year}</div>
                            </div>
                            <span style="font-size:11px; padding:2px 6px; background:#eee; border-radius:4px;">${labels[p.status] || p.status}</span>
                        </div>
                        ${p.myTeam ? `<div style="margin-top:6px; font-size:13px;"><strong>Роль:</strong> ${p.myTeam.role}</div>` : ''}
                        ${members.length ? `
                            <details style="margin-top:6px;">
                                <summary style="cursor:pointer; color:var(--accent); font-size:13px;">Состав команды</summary>
                                <ul style="margin:6px 0 0 18px; padding:0; font-size:13px; color:#444;">
                                    ${members.map(m => `<li>${m.full_name} <span style="color:#888;">(${m.role})</span></li>`).join('')}
                                </ul>
                            </details>
                        ` : ''}
                    </div>
                `;
            }).join('')
            : '<p style="color:#888;padding:6px 0">Проектов пока нет.</p>';

        body.innerHTML = `
            <div class="card" style="margin-bottom:12px;">
                <h4 style="margin-bottom:8px;">Данные студента</h4>
                <div style="font-size:14px; line-height:1.6;">
                    <div><strong>ФИО:</strong> ${s.full_name}</div>
                    <div><strong>Группа:</strong> ${s.group_name || '—'}</div>
                    <div><strong>Рейтинг:</strong> ${s.rating ?? '—'}</div>
                    <div style="margin-top:6px;">${contacts.join('')}</div>
                </div>
            </div>
            <div class="card" style="margin-bottom:0;">
                <h4 style="margin-bottom:8px;">История проектов</h4>
                ${historyHtml}
            </div>
        `;
    },

    closeStudentProfile() {
        document.getElementById('student-profile-modal').classList.add('hidden');
    },

    /* ============================================================
       ОТРИСОВКА ПРОЕКТА (ОДНА КОМАНДА)
       ============================================================ */
    renderProjectEditor() {
        const st = State.teacherState;
        if (!st) return;
        document.getElementById('pe-title').textContent = st.project.title;
        document.getElementById('pe-meta').textContent = `${st.project.semester}-й семестр, ${st.project.year}`;

        const tbody = document.getElementById('single-team-body');
        tbody.innerHTML = '';

        if (!st.teams || st.teams.length === 0 || st.teams[0].members.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#888;padding:10px;">Команда пока пуста. Сформируйте её автоматически или добавьте студентов из запаса.</td></tr>';
        } else {
            const team = st.teams[0];
            team.members.forEach(m => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                <td><a href="#" style="color:var(--accent);" onclick="Teacher.openStudentProfile(${m.id}); return false;">${m.full_name}</a></td>
                <td>${m.group_name || '—'}</td>
                <td><select data-role-for="${m.id}">${State.roles.map(r => `<option ${r === m.role ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
                <td><button class="btn danger" style="padding:4px 10px;font-size:12px" onclick="Teacher.removeFromTeam(${m.id})">Убрать</button></td>`;
                tr.querySelector(`[data-role-for="${m.id}"]`).onchange = e => { Teacher.changeRole(m.id, e.target.value); };
                tbody.appendChild(tr);
            });
        }

        const ubox = document.getElementById('unassigned-list');
        ubox.innerHTML = '';
        if (!st.unassigned || st.unassigned.length === 0) {
            ubox.innerHTML = '<p style="padding:10px;color:#888">Все распределены</p>';
        } else {
            st.unassigned.forEach(s => {
                const div = document.createElement('div');
                div.className = 'list-item';
                div.innerHTML = `<span><a href="#" style="color:var(--accent);" onclick="Teacher.openStudentProfile(${s.id}); return false;">${s.full_name}</a><br><small style="color:#888">${s.group_name || '—'} · рейтинг ${s.rating}</small></span><span style="color:var(--accent);font-size:12px">в команду</span>`;
                div.onclick = (e) => {
                    if (e.target.tagName === 'A') return;
                    Teacher.assignToTeam(s);
                };
                ubox.appendChild(div);
            });
        }

        const btnArchive = document.getElementById('btn-archive-project');
        if (btnArchive) {
            if (st.project.status === 'approved' || st.project.status === 'moderation') {
                btnArchive.style.display = 'inline-block';
            } else {
                btnArchive.style.display = 'none';
            }
        }

        this.loadProjectHistory(st.project.id);
    },

    /* ============================================================
       ИСТОРИЯ ПРОЕКТА (ПЕРЕНОС)
       ============================================================ */
    openArchiveModal() {
        const currentSem = State.teacherState.project.semester;
        const currentYear = State.teacherState.project.year;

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
       ДОБАВЛЕНИЕ СТУДЕНТОВ
       ============================================================ */
    openAddStudentsModal() {
        this._addedStudentIds = [];
        this._lastConflictList = [];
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
            await API.post(
                `/api/projects/${State.currentProjectId}/add_students`,
                { studentIds: this._addedStudentIds }
            );
            this.closeAddStudentsModal();
            await this.loadProjectState();
            this.renderProjectEditor();
        } catch (e) {
            const msg = String(e.message || '');
            if (msg.includes('уже состоят')) {
                await this.handleConflicts();
            } else {
                alert(msg);
            }
        }
    },

    async handleConflicts() {
        try {
            const res = await fetch(`/api/projects/${State.currentProjectId}/add_students`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ studentIds: this._addedStudentIds })
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 409 && Array.isArray(data.conflicts)) {
                this.openConflictModal(data.conflicts);
            } else {
                alert(data.error || 'Не удалось получить информацию о конфликтах');
            }
        } catch (err) {
            alert('Ошибка проверки конфликтов: ' + err.message);
        }
    },

    openConflictModal(conflicts) {
        this._lastConflictList = conflicts;
        const list = document.getElementById('conflict-list');
        if (!list) return;

        list.innerHTML = '';
        conflicts.forEach(c => {
            const div = document.createElement('div');
            div.className = 'conflict-item';
            const period = `${c.semester}-й семестр, ${c.year}`;
            const ownMark = c.is_own
                ? '<span style="color:#2c5aa0;font-size:12px;"> (ваш проект — можно перенести)</span>'
                : '<span style="color:#c0392b;font-size:12px;"> (проект другого преподавателя — перенос недоступен)</span>';
            div.innerHTML = `
                <div class="conflict-name">${c.student_name}</div>
                <div class="conflict-project">Уже в проекте: «${c.project_title}» ${ownMark}</div>
                <div class="conflict-period">${period}</div>
            `;
            list.appendChild(div);
        });

        const hasOwn = conflicts.some(c => c.is_own);
        const btn = document.getElementById('conflict-transfer-btn');
        if (btn) {
            btn.disabled = !hasOwn;
            btn.style.opacity = hasOwn ? '1' : '0.5';
            btn.style.cursor = hasOwn ? 'pointer' : 'not-allowed';
        }

        document.getElementById('conflict-modal').classList.remove('hidden');
    },

    closeConflictModal() {
        document.getElementById('conflict-modal').classList.add('hidden');
        this._lastConflictList = [];
    },

    async confirmTransfer() {
        const conflicts = this._lastConflictList || [];
        const ownConflicts = conflicts.filter(c => c.is_own);
        if (!ownConflicts.length) {
            alert('Нет студентов, которых можно перенести (все конфликты — чужие проекты)');
            return;
        }

        try {
            const res = await API.post(
                `/api/projects/${State.currentProjectId}/add_students`,
                { studentIds: this._addedStudentIds, force: true }
            );
            this.closeConflictModal();
            this.closeAddStudentsModal();
            await this.loadProjectState();
            this.renderProjectEditor();

            if (res && res.blocked && res.blocked.length) {
                const names = res.blocked.map(b => `${b.student_name} («${b.project_title}»)`).join(', ');
                alert(`Перенесены: ${res.moved?.length || 0}.\nНе добавлены (чужие проекты): ${names}`);
            }
        } catch (e) {
            alert('Ошибка переноса: ' + e.message);
        }
    },

    /* ============================================================
       РАБОТА С СОСТАВОМ
       ============================================================ */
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
        this._pendingAssign = { student, team };

        document.getElementById('role-prompt-title').textContent = `Роль для ${student.full_name}`;
        document.getElementById('role-prompt-text').textContent = 'Выберите роль из списка:';

        const select = document.getElementById('role-prompt-select');
        select.innerHTML = State.roles.map(r => `<option value="${r}">${r}</option>`).join('');
        select.value = 'Разработчик';
        if (!State.roles.includes(select.value)) select.value = State.roles[0];

        document.getElementById('role-prompt-modal').classList.remove('hidden');
    },

    closeRolePrompt() {
        document.getElementById('role-prompt-modal').classList.add('hidden');
        this._pendingAssign = null;
    },

    async confirmRolePrompt() {
        const data = this._pendingAssign;
        if (!data) { this.closeRolePrompt(); return; }

        const role = document.getElementById('role-prompt-select').value;
        if (!role) { alert('Выберите роль'); return; }

        const { student, team } = data;
        try {
            await API.post(`/api/projects/${State.currentProjectId}/teams/${team.id}/members`, {
                studentId: student.id,
                role: role
            });
            this.closeRolePrompt();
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