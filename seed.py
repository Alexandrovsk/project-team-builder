from app import create_app
from models import db, User
from auth import hash_password
import random

app = create_app()

# Генератор тестовых контактов
def get_random_contacts():
    phones = ["+7 (999) 123-45-67", "+7 (912) 345-67-89", "+7 (921) 987-65-43", "+7 (905) 111-22-33", "+7 (926) 444-55-66"]
    emails = ["user@mail.ru", "student@yandex.ru", "test@inbox.ru", "dev@mail.ru", "team@yandex.ru"]
    socials = ["vk.com/id12345", "@telegram_user", "vk.com/dev_team", "@student_2026", "vk.com/ivanov"]
    return random.choice(phones), random.choice(emails), random.choice(socials)

with app.app_context():
    if User.query.count() > 0:
        print('[seed] Пользователи уже есть. Если хотите пересоздать, очистите таблицу users.')
        exit(0)

    # 1. Преподаватель
    db.session.add(User(
        uid=User.generate_uid(),
        login='teacher', password_hash=hash_password('12345'),
        role='teacher', full_name='Гаврилова Юлия Сергеевна',
        is_admin=True
    ))

    # 2. Студенты
    # Формат: (логин, ФИО, группа, рейтинг)
    students = [
        # Группа ИС
        ('is1', 'Иванов Иван Иванович', 'ИС – 25', 4),
        ('is2', 'Петров Петр Петрович', 'ИС – 25', 3),
        ('is3', 'Сидорова Анна Сергеевна', 'ИС – 25', 5),
        ('is4', 'Смирнов Алексей Викторович', 'ИС – 25', 4),
        ('is5', 'Кузнецова Мария Дмитриевна', 'ИС – 25', 3),

        # Группа ИВТ
        ('ivt1', 'Анкудинов Станислав Валентинович', 'ИВТ – 25', 4),
        ('ivt2', 'Бароновский Александр Романович', 'ИВТ – 25', 5),
        ('ivt3', 'Вотяков Вадим Романович', 'ИВТ – 25', 3),
        ('ivt4', 'Жолобов Павел Иванович', 'ИВТ – 25', 4),
        ('ivt5', 'Климов Артем Евгеньевич', 'ИВТ – 25', 5),

        # Группа МОАИС
        ('moais1', 'Чернова Анастасия Андреевна', 'МОАИС – 25', 4),
        ('moais2', 'Константинова Любовь Сергеевна', 'МОАИС – 25', 5),
        ('moais3', 'Смирнов Иван Петрович', 'МОАИС – 25', 3),
        ('moais4', 'Кузнецова Анна Сергеевна', 'МОАИС – 25', 5),
        ('moais5', 'Попов Дмитрий Алексеевич', 'МОАИС – 25', 4),
    ]

    for login, name, group, rating in students:
        phone, email, social = get_random_contacts()
        db.session.add(User(
            uid=User.generate_uid(),
            login=login, password_hash=hash_password('12345'),
            role='student', full_name=name, group_name=group, rating=rating,
            contact_phone=phone, contact_email=email, contact_social=social
        ))

    db.session.commit()
    print('[seed] Готово!')
    print('Преподаватель: teacher / 12345')
    print('Студенты (все пароли 12345):')
    print('ИС – 25: is1, is2, is3, is4, is5')
    print('ИВТ – 25: ivt1, ivt2, ivt3, ivt4, ivt5')
    print('МОАИС – 25: moais1, moais2, moais3, moais4, moais5')