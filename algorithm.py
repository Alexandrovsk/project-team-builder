ROLES = ['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик']


def distribute(students, surveys, allowed_roles, team_size=3):
    """
    Формирует ОДНУ команду.
    Возвращает кортеж: ([team], [unassigned]).
    """
    pool = []
    for s in students:
        pool.append({
            **s,
            'priorities': surveys.get(s['id'], []),
            'allowed': allowed_roles.get(s['id']) or ROLES,
        })

    # Сортируем по рейтингу (сначала сильные), затем по алфавиту
    pool.sort(key=lambda s: (-(s['rating'] or 3), s['full_name']))

    team = []
    unassigned = []
    used = set()
    group_count = {}

    # 1. Ищем лидера (Проект менеджер)
    leader = next((s for s in pool if s['id'] not in used and 'Проект менеджер' in s['allowed']), None)
    if leader:
        team.append({**leader, 'role': 'Проект менеджер'})
        used.add(leader['id'])
        group_count[leader['group_name']] = 1
    else:
        # Если явного лидера нет, берем первого, кто может быть PM, или просто первого из списка
        first = next((s for s in pool if s['id'] not in used), None)
        if first:
            team.append({**first, 'role': 'Проект менеджер'})
            used.add(first['id'])
            group_count[first['group_name']] = 1

    # 2. Заполняем остальные роли
    for need in ROLES:
        if len(team) >= team_size or need == 'Проект менеджер':
            continue
        
        # Ищем кандидата, у которого эта роль в allowed и лимит по группе не превышен (< 2)
        cand = next((s for s in pool
                     if s['id'] not in used
                     and need in s['allowed']
                     and group_count.get(s['group_name'], 0) < 2), None)
        if cand:
            team.append({**cand, 'role': need})
            used.add(cand['id'])
            group_count[cand['group_name']] = group_count.get(cand['group_name'], 0) + 1

    # 3. Добиваем до team_size, если есть свободные места (любыми доступными ролями)
    while len(team) < team_size:
        filler = next((s for s in pool
                       if s['id'] not in used
                       and group_count.get(s['group_name'], 0) < 2), None)
        if not filler:
            break
            
        taken = [m['role'] for m in team]
        free = [r for r in ROLES if r not in taken and r in filler['allowed']]
        best = next((r for r in filler['priorities'] if r in free), free[0] if free else None)
        
        if not best:
            break
            
        team.append({**filler, 'role': best})
        used.add(filler['id'])
        group_count[filler['group_name']] = group_count.get(filler['group_name'], 0) + 1

    # 4. Всех остальных — в запас
    for s in pool:
        if s['id'] not in used:
            unassigned.append(s)

    # Возвращаем список из одной команды (если она не пустая) и нераспределенных
    return [team] if team else [], unassigned