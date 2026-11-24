const Notifications = {
    async check() {
        if (!State.user) return;
        try {
            const data = await API.get('/api/projects/notifications');

            // Определяем, какая иконка сейчас на экране (студент или препод)
            const badgeId = State.user.role === 'student' ? 'student-notify-badge' : 'teacher-notify-badge';
            const badge = document.getElementById(badgeId);

            if (badge) {
                if (data.unread > 0) {
                    badge.textContent = data.unread;
                    badge.classList.remove('hidden');
                } else {
                    badge.classList.add('hidden');
                }
            }
        } catch (e) {
            console.error('Ошибка проверки уведомлений:', e);
        }
    },

    async show() {
        try {
            const data = await API.get('/api/projects/notifications');
            const list = document.getElementById('notifications-list');
            list.innerHTML = '';

            if (!data.list.length) {
                list.innerHTML = '<p style="padding:20px;text-align:center;color:#888">Уведомлений пока нет</p>';
            } else {
                data.list.forEach(n => {
                    const div = document.createElement('div');
                    // Если уведомление непрочитанное — подсвечиваем фоном
                    div.className = `notify-item ${n.is_read ? '' : 'unread'}`;
                    div.innerHTML = `
                        <div class="notify-title">${n.title}</div>
                        <div class="notify-msg">${n.message}</div>
                        <div class="notify-date">${n.created_at}</div>
                    `;
                    list.appendChild(div);
                });
            }
            document.getElementById('notifications-modal').classList.remove('hidden');

            // После открытия окна сразу помечаем все как прочитанные (счетчик исчезнет)
            // Но сами плашки в списке останутся, пока пользователь не закроет окно.
            await this.markReadSilent();

        } catch (e) {
            alert('Ошибка загрузки уведомлений: ' + e.message);
        }
    },

    async markRead() {
        try {
            await API.post('/api/projects/notifications/read', {});
            this.check(); // Обновить счетчик на колокольчике
            document.getElementById('notifications-modal').classList.add('hidden');
        } catch (e) { alert(e.message); }
    },

    // Тихое прочтение при открытии окна (чтобы счетчик исчез, но список остался на экране)
    async markReadSilent() {
        try {
            await API.post('/api/projects/notifications/read', {});
            this.check();
        } catch (e) { /* игнорируем */ }
    }
};

// Запускаем проверку уведомлений каждые 15 секунд
setInterval(() => Notifications.check(), 15000);