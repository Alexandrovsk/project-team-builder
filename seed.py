from app import create_app
from models import (
    db, User, Project, ProjectStudent, Survey, Team, TeamMember,
    Notification, ProjectHistory
)
from auth import hash_password
import json
import random

app = create_app()

PHONES = [
    "+7 (999) 123-45-67", "+7 (912) 345-67-89", "+7 (921) 987-65-43",
    "+7 (905) 111-22-33", "+7 (926) 444-55-66", "+7 (903) 777-88-99"
]
EMAILS = [
    "user@mail.ru", "student@yandex.ru", "test@inbox.ru",
    "dev@mail.ru", "team@yandex.ru", "student@mail.ru"
]
SOCIALS = [
    "vk.com/id12345", "@telegram_user", "vk.com/dev_team",
    "@student_2026", "vk.com/ivanov", "@team_lead"
]

ROLES = ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик']


def rand_contacts():
    return random.choice(PHONES), random.choice(EMAILS), random.choice(SOCIALS)


with app.app_context():
    if User.query.count() > 0:
        print('[seed] В базе уже есть пользователи. Очистите таблицы, если хотите пересоздать.')
        exit(0)

    # ------------------------------------------------------------
    # 1. Преподаватели
    # ------------------------------------------------------------
    teachers = [
        User(
            uid=User.generate_uid(),
            login='teacher', password_hash=hash_password('12345'),
            role='teacher', full_name='Гаврилова Юлия Сергеевна',
            is_admin=True
        ),
        User(
            uid=User.generate_uid(),
            login='teacher2', password_hash=hash_password('12345'),
            role='teacher', full_name='Орлов Михаил Андреевич',
            is_admin=False
        ),
    ]
    for t in teachers:
        db.session.add(t)
    db.session.flush()

    teacher_main = teachers[0]
    teacher_second = teachers[1]

    # ------------------------------------------------------------
    # 2. Студенты (больше групп и людей)
    # ------------------------------------------------------------
    students_data = [
        # ИС – 25
        ('is1', 'Иванов Иван Иванович', 'ИС – 25', 4),
        ('is2', 'Петров Петр Петрович', 'ИС – 25', 3),
        ('is3', 'Сидорова Анна Сергеевна', 'ИС – 25', 5),
        ('is4', 'Смирнов Алексей Викторович', 'ИС – 25', 4),
        ('is5', 'Кузнецова Мария Дмитриевна', 'ИС – 25', 3),

        # ИВТ – 25
        ('ivt1', 'Анкудинов Станислав Валентинович', 'ИВТ – 25', 4),
        ('ivt2', 'Бароновский Александр Романович', 'ИВТ – 25', 5),
        ('ivt3', 'Вотяков Вадим Романович', 'ИВТ – 25', 3),
        ('ivt4', 'Жолобов Павел Иванович', 'ИВТ – 25', 4),
        ('ivt5', 'Климов Артем Евгеньевич', 'ИВТ – 25', 5),

        # МОАИС – 25
        ('moais1', 'Чернова Анастасия Андреевна', 'МОАИС – 25', 4),
        ('moais2', 'Константинова Любовь Сергеевна', 'МОАИС – 25', 5),
        ('moais3', 'Смирнов Иван Петрович', 'МОАИС – 25', 3),
        ('moais4', 'Кузнецова Анна Сергеевна', 'МОАИС – 25', 5),
        ('moais5', 'Попов Дмитрий Алексеевич', 'МОАИС – 25', 4),

        # ПМИБ – 24
        ('pmib1', 'Волкова Екатерина Олеговна', 'ПМИБ – 24', 4),
        ('pmib2', 'Морозов Денис Игоревич', 'ПМИБ – 24', 3),
        ('pmib3', 'Лебедева Ольга Витальевна', 'ПМИБ – 24', 5),
        ('pmib4', 'Титов Кирилл Максимович', 'ПМИБ – 24', 4),
        ('pmib5', 'Фролова Дарья Алексеевна', 'ПМИБ – 24', 3),

        # ИВТ – 24
        ('ivt24_1', 'Никитин Артем Сергеевич', 'ИВТ – 24', 4),
        ('ivt24_2', 'Белова Полина Андреевна', 'ИВТ – 24', 4),
        ('ivt24_3', 'Гусев Максим Олегович', 'ИВТ – 24', 3),
        ('ivt24_4', 'Козлова Виктория Игоревна', 'ИВТ – 24', 5),
        ('ivt24_5', 'Павлов Роман Дмитриевич', 'ИВТ – 24', 4),
    ]

    students = {}
    for login, name, group, rating in students_data:
        phone, email, social = rand_contacts()
        u = User(
            uid=User.generate_uid(),
            login=login, password_hash=hash_password('12345'),
            role='student', full_name=name, group_name=group, rating=rating,
            contact_phone=phone, contact_email=email, contact_social=social
        )
        db.session.add(u)
        students[login] = u

    db.session.flush()

    # ------------------------------------------------------------
    # Вспомогательные функции
    # ------------------------------------------------------------
    def add_participants(project, logins, allowed=None):
        for lg in logins:
            u = students[lg]
            roles_json = None
            if allowed and lg in allowed:
                roles_json = json.dumps(allowed[lg], ensure_ascii=False)
            db.session.add(ProjectStudent(
                project_id=project.id,
                student_id=u.id,
                allowed_roles=roles_json
            ))

    def add_surveys(project, mapping):
        # mapping: { login: [роли в порядке приоритета] }
        for lg, priorities in mapping.items():
            u = students[lg]
            db.session.add(Survey(
                project_id=project.id,
                student_id=u.id,
                priorities=json.dumps(priorities, ensure_ascii=False),
                is_read=True
            ))

    def add_team(project, members_with_roles, team_name='Основная команда'):
        # members_with_roles: [(login, role), ...]
        team = Team(project_id=project.id, name=team_name)
        db.session.add(team)
        db.session.flush()
        for lg, role in members_with_roles:
            u = students[lg]
            db.session.add(TeamMember(
                team_id=team.id,
                student_id=u.id,
                role=role
            ))
        return team

    def add_notification(user, title, message, is_read=False):
        db.session.add(Notification(
            user_id=user.id,
            title=title,
            message=message,
            is_read=is_read
        ))

    # ------------------------------------------------------------
    # 3. Проекты
    # ------------------------------------------------------------

    # --- Проект 1: завершённый, прошлый семестр ---
    p1 = Project(
        title='Система управления библиотекой',
        teacher_id=teacher_main.id,
        semester=1, year=2026, status='finished'
    )
    db.session.add(p1)
    db.session.flush()

    add_participants(p1, ['is1', 'is2', 'is3', 'ivt1', 'ivt2', 'moais1'])
    add_surveys(p1, {
        'is1': ['Разработчик', 'Тестировщик', 'Аналитик', 'Проектировщик', 'Проект менеджер'],
        'is2': ['Тестировщик', 'Разработчик', 'Аналитик', 'Проектировщик', 'Проект менеджер'],
        'is3': ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик'],
        'ivt1': ['Проектировщик', 'Аналитик', 'Разработчик', 'Проект менеджер', 'Тестировщик'],
        'ivt2': ['Аналитик', 'Проект менеджер', 'Разработчик', 'Проектировщик', 'Тестировщик'],
        'moais1': ['Разработчик', 'Проектировщик', 'Аналитик', 'Тестировщик', 'Проект менеджер'],
    })
    add_team(p1, [
        ('is3', 'Проект менеджер'),
        ('ivt2', 'Аналитик'),
        ('ivt1', 'Проектировщик'),
        ('is1', 'Разработчик'),
        ('moais1', 'Разработчик'),
        ('is2', 'Тестировщик'),
    ])

    # история для p1
    snapshot1 = [{
        'name': 'Основная команда',
        'members': [
            {'full_name': students['is3'].full_name, 'group_name': students['is3'].group_name,
             'role': 'Проект менеджер'},
            {'full_name': students['ivt2'].full_name, 'group_name': students['ivt2'].group_name,
             'role': 'Аналитик'},
            {'full_name': students['ivt1'].full_name, 'group_name': students['ivt1'].group_name,
             'role': 'Проектировщик'},
            {'full_name': students['is1'].full_name, 'group_name': students['is1'].group_name,
             'role': 'Разработчик'},
            {'full_name': students['moais1'].full_name, 'group_name': students['moais1'].group_name,
             'role': 'Разработчик'},
            {'full_name': students['is2'].full_name, 'group_name': students['is2'].group_name,
             'role': 'Тестировщик'},
        ]
    }]
    db.session.add(ProjectHistory(
        project_id=p1.id, semester=1, year=2026,
        snapshot_data=json.dumps(snapshot1, ensure_ascii=False)
    ))

    # --- Проект 2: утверждён, текущий семестр ---
    p2 = Project(
        title='Мобильное приложение для расписания',
        teacher_id=teacher_main.id,
        semester=2, year=2026, status='approved'
    )
    db.session.add(p2)
    db.session.flush()

    add_participants(p2, ['is3', 'is4', 'is5', 'ivt3', 'ivt4', 'ivt5', 'moais2', 'moais3', 'moais4'])
    add_surveys(p2, {
        'is3': ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик'],
        'is4': ['Разработчик', 'Тестировщик', 'Проектировщик', 'Аналитик', 'Проект менеджер'],
        'is5': ['Тестировщик', 'Разработчик', 'Аналитик', 'Проектировщик', 'Проект менеджер'],
        'ivt3': ['Разработчик', 'Проектировщик', 'Аналитик', 'Тестировщик', 'Проект менеджер'],
        'ivt4': ['Проектировщик', 'Аналитик', 'Разработчик', 'Тестировщик', 'Проект менеджер'],
        'ivt5': ['Аналитик', 'Проект менеджер', 'Разработчик', 'Проектировщик', 'Тестировщик'],
        'moais2': ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик'],
        'moais3': ['Тестировщик', 'Разработчик', 'Проектировщик', 'Аналитик', 'Проект менеджер'],
        'moais4': ['Аналитик', 'Разработчик', 'Проектировщик', 'Тестировщик', 'Проект менеджер'],
    })
    add_team(p2, [
        ('is3', 'Проект менеджер'),
        ('ivt5', 'Аналитик'),
        ('ivt4', 'Проектировщик'),
        ('is4', 'Разработчик'),
        ('ivt3', 'Разработчик'),
        ('is5', 'Тестировщик'),
    ])
    # часть студентов оставляем в запасе (moais2, moais3, moais4) — чтобы было видно «Запас»

    # --- Проект 3: на модерации, текущий семестр ---
    p3 = Project(
        title='Платформа для онлайн-курсов',
        teacher_id=teacher_second.id,
        semester=2, year=2026, status='moderation'
    )
    db.session.add(p3)
    db.session.flush()

    add_participants(p3, ['pmib1', 'pmib2', 'pmib3', 'pmib4', 'pmib5', 'ivt24_1', 'ivt24_2', 'ivt24_3'])
    add_surveys(p3, {
        'pmib1': ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик'],
        'pmib2': ['Разработчик', 'Тестировщик', 'Аналитик', 'Проектировщик', 'Проект менеджер'],
        'pmib3': ['Аналитик', 'Проектировщик', 'Проект менеджер', 'Разработчик', 'Тестировщик'],
        'pmib4': ['Проектировщик', 'Разработчик', 'Аналитик', 'Тестировщик', 'Проект менеджер'],
        'pmib5': ['Тестировщик', 'Разработчик', 'Аналитик', 'Проектировщик', 'Проект менеджер'],
        'ivt24_1': ['Разработчик', 'Проектировщик', 'Аналитик', 'Тестировщик', 'Проект менеджер'],
        'ivt24_2': ['Аналитик', 'Проект менеджер', 'Разработчик', 'Проектировщик', 'Тестировщик'],
        'ivt24_3': ['Проектировщик', 'Аналитик', 'Разработчик', 'Тестировщик', 'Проект менеджер'],
    })
    add_team(p3, [
        ('pmib1', 'Проект менеджер'),
        ('ivt24_2', 'Аналитик'),
        ('pmib4', 'Проектировщик'),
        ('pmib2', 'Разработчик'),
        ('ivt24_1', 'Разработчик'),
        ('pmib5', 'Тестировщик'),
    ])
    # в запасе: pmib3, ivt24_3

    # --- Проект 4: ожидание анкет, текущий семестр ---
    p4 = Project(
        title='Веб-сервис для волонтёров',
        teacher_id=teacher_main.id,
        semester=2, year=2026, status='waiting'
    )
    db.session.add(p4)
    db.session.flush()

    add_participants(p4, ['ivt24_4', 'ivt24_5', 'moais5', 'is1', 'is2'])

    # --- Проект 5: ожидание анкет, другой преподаватель, прошлый год ---
    p5 = Project(
        title='Аналитическая система университета',
        teacher_id=teacher_second.id,
        semester=1, year=2026, status='waiting'
    )
    db.session.add(p5)
    db.session.flush()

    add_participants(p5, ['moais1', 'moais5', 'pmib5'])

    # ------------------------------------------------------------
    # 4. Уведомления (чтобы у пользователей были непрочитанные)
    # ------------------------------------------------------------
    add_notification(
        teacher_main, 'Проект создан',
        'Вы создали проект «Мобильное приложение для расписания» (2-й семестр, 2026).',
        is_read=True
    )
    add_notification(
        teacher_main, 'Команда утверждена',
        'Команда проекта «Мобильное приложение для расписания» утверждена.',
        is_read=False
    )
    add_notification(
        teacher_second, 'Новые анкеты',
        'Студенты заполнили анкеты в проекте «Платформа для онлайн-курсов».',
        is_read=False
    )
    add_notification(
        students['is3'], 'Вы в команде!',
        'Вы назначены проект-менеджером в проекте «Мобильное приложение для расписания».',
        is_read=False
    )
    add_notification(
        students['is4'], 'Вы в команде!',
        'Вы назначены разработчиком в проекте «Мобильное приложение для расписания».',
        is_read=True
    )
    add_notification(
        students['is1'], 'Проект завершён',
        'Проект «Система управления библиотекой» завершён. Спасибо за работу!',
        is_read=False
    )

    # ------------------------------------------------------------
    # Сохранение
    # ------------------------------------------------------------
    db.session.commit()

    print('[seed] Готово!')
    print('Преподаватели (пароль 12345):')
    print('  teacher  — Гаврилова Юлия Сергеевна (админ)')
    print('  teacher2 — Орлов Михаил Андреевич')
    print('Студенты (все пароли 12345):')
    print('  ИС – 25:    is1..is5')
    print('  ИВТ – 25:   ivt1..ivt5')
    print('  МОАИС – 25: moais1..moais5')
    print('  ПМИБ – 24:  pmib1..pmib5')
    print('  ИВТ – 24:   ivt24_1..ivt24_5')
    print('Проекты:')
    print('  1) Система управления библиотекой — finished (1/2026, teacher)')
    print('  2) Мобильное приложение для расписания — approved (2/2026, teacher)')
    print('  3) Платформа для онлайн-курсов — moderation (2/2026, teacher2)')
    print('  4) Веб-сервис для волонтёров — waiting (2/2026, teacher)')
    print('  5) Аналитическая система университета — waiting (1/2026, teacher2)')