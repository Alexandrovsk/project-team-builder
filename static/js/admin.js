const Admin = {
    users: [],
    currentUserId: null,

    async showUsers() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
        try {
            this.users = await API.get('/api/admin/users');
            this.renderUsers();
            Router.page('#teacher-content', 'admin-users');
        } catch (e) { alert(e.message); }
    },

    renderUsers() {
        const tbody = document.getElementById('admin-users-body');
        tbody.innerHTML = '';

        const q = (document.getElementById('admin-search')?.value || '').trim().toLowerCase();
        const showTeachers = document.getElementById('admin-show-teachers')?.checked;

        const filtered = this.users.filter(u => {
            if (!showTeachers && u.role === 'teacher') return false;
            if (!q) return true;
            return u.login.toLowerCase().includes(q)
                || u.full_name.toLowerCase().includes(q)
                || (u.uid && u.uid.toLowerCase().includes(q));
        });

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#888">Никого не найдено</td></tr>';
            return;
        }

        filtered.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
        <td>${u.id}</td>
        <td style="font-family:monospace;font-size:11px" title="${u.uid}">
          ${u.uid.substring(0, 8)}…
        </td>
        <td>${u.login}</td>
        <td>${u.full_name}</td>
        <td>${u.role === 'teacher' ? 'Преподаватель' : 'Студент'}</td>
        <td>${u.group_name || '—'}</td>
        <td>${u.rating ?? '—'}</td>
        <td>${u.is_admin ? '✅' : '—'}</td>
        <td>
          <button class="btn" style="padding:4px 10px;font-size:12px"
                  onclick="Admin.editUser(${u.id})">Изменить</button>
        </td>`;
            tbody.appendChild(tr);
        });
    },

    filterUsers() { this.renderUsers(); },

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