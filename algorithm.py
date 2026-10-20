ROLES = ['Проект менеджер','Аналитик','Проектировщик','Разработчик','Тестировщик']


def distribute(students, surveys, allowed_roles, team_size=3):
    pool = []
    for s in students:
        pool.append({
            **s,
            'priorities': surveys.get(s['id'], []),
            'allowed': allowed_roles.get(s['id']) or ROLES,
        })

    pool.sort(key=lambda s: (-(s['rating'] or 3), s['full_name']))

    teams, unassigned, used = [], [], set()

    while True:
        team = []
        group_count = {}

        leader = next((s for s in pool
                       if s['id'] not in used and 'Проект менеджер' in s['allowed']), None)
        if not leader:
            break

        team.append({**leader, 'role': 'Проект менеджер'})
        used.add(leader['id'])
        group_count[leader['group_name']] = 1

        for need in ROLES:
            if len(team) >= team_size or need == 'Проект менеджер':
                continue
            cand = next((s for s in pool
                         if s['id'] not in used
                         and need in s['allowed']
                         and group_count.get(s['group_name'], 0) < 2), None)
            if cand:
                team.append({**cand, 'role': need})
                used.add(cand['id'])
                group_count[cand['group_name']] = group_count.get(cand['group_name'], 0) + 1

        while len(team) < team_size:
            filler = next((s for s in pool
                           if s['id'] not in used
                           and group_count.get(s['group_name'], 0) < 2), None)
            if not filler: break
            taken = [m['role'] for m in team]
            free = [r for r in ROLES if r not in taken and r in filler['allowed']]
            best = next((r for r in filler['priorities'] if r in free), free[0] if free else None)
            if not best: break
            team.append({**filler, 'role': best})
            used.add(filler['id'])
            group_count[filler['group_name']] = group_count.get(filler['group_name'], 0) + 1

        if len(team) >= 2:
            teams.append(team)
        else:
            for m in team: used.discard(m['id'])
            break

    for s in pool:
        if s['id'] not in used:
            unassigned.append(s)

    return teams, unassigned