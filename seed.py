from app import create_app
from models import db, User
from auth import hash_password

app = create_app()

with app.app_context():
    if User.query.count() > 0:
        print('[seed] Пользователи уже есть.')
        exit(0)

    db.session.add(User(
        uid=User.generate_uid(),
        login='teacher', password_hash=hash_password('12345'),
        role='teacher', full_name='Гаврилова Юлия Сергеевна',
        is_admin=True
    ))

    students = [
        ('student', 'Чернова Анастасия Андреевна', 'ПМИБ – 25', 4),
        ('stud2',   'Анкудинов Станислав Валентинович', 'ПМИБ – 25', 3),
        ('stud3',   'Бароновский Александр Романович', 'ПМИБ – 24', 5),
        ('stud4',   'Вотяков Вадим Романович', 'ПМИБ – 25', 4),
        ('stud5',   'Жолобов Павел Иванович', 'ПМИБ – 24', 3),
        ('stud6',   'Климов Артем Евгеньевич', 'ПМИБ – 23', 4),
        ('stud7',   'Константинова Любовь Сергеевна', 'МОАИС – 25', 5),
        ('stud8',   'Смирнов Иван Петрович', 'ПМИБ – 25', 3),
        ('stud9',   'Кузнецова Анна Сергеевна', 'ПМИБ – 24', 5),
        ('stud10',  'Попов Дмитрий Алексеевич', 'МОАИС – 25', 4),
    ]
    for login, name, group, rating in students:
        db.session.add(User(
            uid=User.generate_uid(),
            login=login, password_hash=hash_password('12345'),
            role='student', full_name=name, group_name=group, rating=rating
        ))

    db.session.commit()
    print('[seed] Готово: teacher/12345 (админ), student/12345, stud2..stud10/12345')