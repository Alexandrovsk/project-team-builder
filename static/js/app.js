const App = {
    async init() {
        try {
            State.user = await API.get('/api/auth/me');
            await this.routeToUser();
        } catch {
            Router.show('screen-auth');
            Auth.showLogin();
        }
    },

    async routeToUser() {
        if (State.user.role === 'student') {
            document.getElementById('student-name').textContent = State.user.full_name;
            await Student.load();
            Router.show('screen-student');
            Student.go('profile');
        } else {
            document.getElementById('teacher-name').textContent = State.user.full_name;

            const adminItem = document.getElementById('admin-menu-item');
            if (adminItem) {
                if (State.user.is_admin) {
                    adminItem.classList.remove('hidden');
                } else {
                    adminItem.classList.add('hidden');
                }
            }

            await Teacher.load();
            Router.show('screen-teacher');
            Teacher.go('mailing');
        }

        // Первая проверка уведомлений сразу после входа
        checkNotifications();
    }
};

/* ==========================================================
   УВЕДОМЛЕНИЯ
   ========================================================== */
async function checkNotifications() {
    if (!State.user) return;

    try {
        const notif = await API.get('/api/projects/my/notifications');

        if (State.user.role === 'student') {
            const el = document.getElementById('student-dd-project');
            if (!el) return;
            const baseText = 'Мой проект';
            if (notif.student_needs_survey) {
                el.innerHTML = `<span style="display:inline-block;width:8px;height:8px;background:#e74c3c;border-radius:50%;margin-right:6px"></span>${baseText}`;
            } else {
                el.innerHTML = baseText;
            }
        }

        if (State.user.role === 'teacher') {
            const el = document.getElementById('teacher-dd-projects');
            if (!el) return;
            const baseText = 'Мои проекты';
            if (notif.unread_surveys > 0) {
                el.innerHTML = `${baseText} <span style="background:#e74c3c;color:white;border-radius:10px;padding:0 6px;font-size:11px;margin-left:5px">${notif.unread_surveys}</span>`;
            } else {
                el.innerHTML = baseText;
            }
        }
    } catch (e) {
        console.error('Ошибка проверки уведомлений:', e);
    }
}

// Проверка каждые 10 секунд
setInterval(checkNotifications, 10000);

document.addEventListener('DOMContentLoaded', () => App.init());