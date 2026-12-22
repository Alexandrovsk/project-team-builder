const Admin = {
    users: [],
    currentUserId: null,
    pageSize: 10,
    studentsPage: 1,
    teachersPage: 1,

    async showUsers() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
        try {
            this.users = await API.get('/api/admin/users');
            this.studentsPage = 1;
            this.teachersPage = 1;
            this.renderTeachers();
            this.renderStudents();
            Router.page('#teacher-content', 'admin-users');
        } catch (e) { alert(e.message); }
    },

    onSearch() {
        this.studentsPage = 1;
        this.teachersPage = 1;
        this.renderTeachers();
        this.renderStudents();
    },

    onToggleTeachers() {
        this.teachersPage = 1;
        this.renderTeachers();
    },

    _getQuery() {
        return (document.getElementById('admin-search')?.value || '').trim().toLowerCase();
    },

    _matches(u, q) {
        if (!q) return true;
        return u.login.toLowerCase().includes(q)
            || u.full_name.toLowerCase().includes(q);
    },

    _renderPagination(containerId, total, page, onPageFnName) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const pages = Math.max(1, Math.ceil(total / this.pageSize));
        if (pages <= 1) {
            container.innerHTML = '';
            return;
        }

        const btn = (label, p, disabled, active) =>
            `<button class="page-btn ${active ? 'active' : ''}" ${disabled ? 'disabled' : ''}
                onclick="Admin.${onPageFnName}(${p})">${label}</button>`;

        let html = btn('←', page - 1, page <= 1, false);
        for (let p = 1; p <= pages; p++) {
            html += btn(p, p, false, p === page);
        }
        html += btn('→', page + 1, page >= pages, false);
        container.innerHTML = html;
    },

    goStudentsPage(p) { this.studentsPage = p; this.renderStudents(); },
    goTeachersPage(p) { this.teachersPage = p; this.renderTeachers(); },

    renderStudents() {
        const tbody = document.getElementById('admin-students-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        const q = this._getQuery();
        const filtered = this.users.filter(u => u.role !== 'teacher' && this._matches(u, q));

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#888">Никого не найдено</td></tr>';
            this._renderPagination('admin-students-pagination', 0, 1, 'goStudentsPage');
            return;
        }

        const pages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
        if (this.studentsPage > pages) this.studentsPage = pages;
        const start = (this.studentsPage - 1) * this.pageSize;
        const slice = filtered.slice(start, start + this.pageSize);

        slice.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${u.id}</td>
                <td>${u.login}</td>
                <td>${u.full_name}</td>
                <td>${u.group_name || '—'}</td>
                <td>${u.rating ?? '—'}</td>
                <td>
                  <button class="btn" style="padding:4px 10px;font-size:12px"
                          onclick="Admin.editUser(${u.id})">Изменить</button>
                </td>`;
            tbody.appendChild(tr);
        });

        this._renderPagination('admin-students-pagination', filtered.length, this.studentsPage, 'goStudentsPage');
    },

    renderTeachers() {
        const card = document.getElementById('admin-teachers-card');
        const tbody = document.getElementById('admin-teachers-body');
        const showTeachers = document.getElementById('admin-show-teachers')?.checked;

        if (!showTeachers) {
            card.classList.add('hidden');
            return;
        }
        card.classList.remove('hidden');
        tbody.innerHTML = '';

        const q = this._getQuery();
        const filtered = this.users.filter(u => u.role === 'teacher' && this._matches(u, q));

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#888">Никого не найдено</td></tr>';
            this._renderPagination('admin-teachers-pagination', 0, 1, 'goTeachersPage');
            return;
        }

        const pages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
        if (this.teachersPage > pages) this.teachersPage = pages;
        const start = (this.teachersPage - 1) * this.pageSize;
        const slice = filtered.slice(start, start + this.pageSize);

        slice.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${u.id}</td>
                <td>${u.login}</td>
                <td>${u.full_name}</td>
                <td>${u.is_admin ? 'да' : '—'}</td>
                <td>
                  <button class="btn" style="padding:4px 10px;font-size:12px"
                          onclick="Admin.editUser(${u.id})">Изменить</button>
                </td>`;
            tbody.appendChild(tr);
        });

        this._renderPagination('admin-teachers-pagination', filtered.length, this.teachersPage, 'goTeachersPage');
    },

    editUser(id) {
        const u = this.users.find(x => x.id === id);
        if (!u) return;
        this.currentUserId = id;

        document.getElementById('admin-edit-title').textContent = u.full_name;
        document.getElementById('admin-edit-uid').textContent = u.uid;
        document.getElementById('admin-edit-login').textContent = u.login;
        document.getElementById('admin-edit-name').value = u.full_name;
        document.getElementById('admin-edit-role').value = u.role;
        document.getElementById('admin-edit-group').value = u.group_name || '';
        document.getElementById('admin-edit-rating').value = u.rating ?? 3;
        document.getElementById('admin-edit-is-admin').checked = !!u.is_admin;
        document.getElementById('admin-edit-password').value = '';

        this.onRoleChange();
        Router.page('#teacher-content', 'admin-user-edit');
    },

    onRoleChange() {
        const role = document.getElementById('admin-edit-role').value;
        document.getElementById('admin-edit-student-fields')
            .classList.toggle('hidden', role !== 'student');
        document.getElementById('admin-edit-admin-fields')
            .classList.toggle('hidden', role !== 'teacher');
    },

    async saveUser() {
        const id = this.currentUserId;
        if (!id) return;

        const payload = {
            full_name: document.getElementById('admin-edit-name').value.trim(),
            role: document.getElementById('admin-edit-role').value,
        };

        if (payload.role === 'student') {
            payload.group_name = document.getElementById('admin-edit-group').value.trim();
            payload.rating = parseInt(document.getElementById('admin-edit-rating').value) || 3;
        } else {
            payload.is_admin = document.getElementById('admin-edit-is-admin').checked;
        }

        const pwd = document.getElementById('admin-edit-password').value;
        if (pwd) payload.password = pwd;

        try {
            await API.patch(`/api/admin/users/${id}`, payload);
            await this.showUsers();
        } catch (e) { alert(e.message); }
    },

    async deleteUser() {
        const id = this.currentUserId;
        if (!id) return;
        if (!confirm('Удалить этого пользователя? Действие необратимо.')) return;
        try {
            await API.del(`/api/admin/users/${id}`);
            await this.showUsers();
        } catch (e) { alert(e.message); }
    }
};