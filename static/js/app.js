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
                adminItem.classList.toggle('hidden', !State.user.is_admin);
            }

            await Teacher.load();
            Router.show('screen-teacher');
            Teacher.go('profile'); // По умолчанию открываем профиль
        }

        // Запускаем проверку уведомлений (колокольчик)
        if (typeof Notifications !== 'undefined') {
            Notifications.check();
        }
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());