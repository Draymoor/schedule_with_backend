# Новое поведение (не из mock): admin-CRUD, health, CSRF, version-guard.
from .conftest import Server, login


async def test_health_ok(server):
    response = await server.get('/api/health')
    assert response.status_code == 200
    assert response.json() == {'status': 'ok', 'database': 'connected'}


async def test_health_503_when_database_down(server, monkeypatch):
    from server.app.api import routes
    from sqlalchemy.exc import OperationalError

    def broken_execute(*args, **kwargs):
        raise OperationalError('SELECT 1', {}, None)

    monkeypatch.setattr(routes, 'health', routes.health)  # no-op, патчим сессию
    with server.app.state.Session() as db:
        monkeypatch.setattr(db, 'execute', broken_execute)
    # проще: подменить Depends-зависимость
    from server.app.db import get_session as default_get_session

    def broken_session():
        class Broken:
            def execute(self, *args, **kwargs):
                raise OperationalError('SELECT 1', {}, None)
        yield Broken()

    server.app.dependency_overrides[default_get_session] = broken_session
    try:
        response = await server.get('/api/health')
        assert response.status_code == 503
        assert response.json() == {'message': 'База данных недоступна'}
    finally:
        from server.app.main import create_app  # noqa: F401
        server.app.dependency_overrides.pop(default_get_session, None)


async def test_admin_crud_rooms(server):
    cookies = await login(server, 'admin')
    listing = await server.get('/api/rooms', cookies=cookies)
    assert listing.status_code == 200
    assert len(listing.json()) == 4

    created = await server.post('/api/rooms', cookies=cookies, json={'name': 'В-303'})
    assert created.status_code == 201
    room_id = created.json()['id']
    assert created.json()['name'] == 'В-303'

    updated = await server.patch(f'/api/rooms/{room_id}', cookies=cookies, json={'name': 'В-303а'})
    assert updated.status_code == 200
    assert updated.json()['name'] == 'В-303а'

    # аудитория с событиями/бронями не удаляется
    busy = await server.delete('/api/rooms/a101', cookies=cookies)
    assert busy.status_code == 409

    deleted = await server.delete(f'/api/rooms/{room_id}', cookies=cookies)
    assert deleted.status_code == 204


async def test_user_gets_403_on_rooms(server):
    cookies = await login(server, 'anna')
    denied = await server.post('/api/rooms', cookies=cookies, json={'name': 'X'})
    assert denied.status_code == 403


async def test_guest_gets_401_on_rooms(server):
    denied = await server.get('/api/rooms', cookies={})
    assert denied.status_code == 401


async def test_users_crud_and_last_admin_protection(server):
    cookies = await login(server, 'admin')
    listing = await server.get('/api/users', cookies=cookies)
    assert listing.status_code == 200
    assert {user['login'] for user in listing.json()} == {'anna', 'ivan', 'admin'}

    created = await server.post('/api/users', cookies=cookies,
                                json={'login': 'new', 'name': 'Новый', 'role': 'user', 'password': 'new123'})
    assert created.status_code == 201
    user_id = created.json()['id']
    assert 'password' not in created.json()

    updated = await server.patch(f'/api/users/{user_id}', cookies=cookies, json={'blocked': True})
    assert updated.status_code == 200
    assert updated.json()['blocked'] is True

    # заблокированный не может войти
    blocked_login = await server.post('/api/login', json={'login': 'new', 'password': 'new123'})
    assert blocked_login.status_code == 401

    # удаление последнего активного админа запрещено
    admin = next(user for user in listing.json() if user['login'] == 'admin')
    refused = await server.delete(f'/api/users/{admin["id"]}', cookies=cookies)
    assert refused.status_code == 409

    deleted = await server.delete(f'/api/users/{user_id}', cookies=cookies)
    assert deleted.status_code == 204


async def test_event_detail_public(server):
    response = await server.get('/api/events/seminar')
    assert response.status_code == 200
    assert response.json()['id'] == 'seminar'
    missing = await server.get('/api/events/missing')
    assert missing.status_code == 404


async def test_csrf_blocks_foreign_origin(server):
    # CORSMiddleware не блокирует запрос, а не выдаёт CORS-заголовок — браузер не отдаст ответ
    response = await server.post('/api/login', json={'login': 'anna', 'password': 'anna123'},
                                 headers={'Origin': 'http://evil.example'})
    assert response.status_code == 200
    assert 'access-control-allow-origin' not in response.headers


async def test_version_guard(server):
    response = await server.get('/api/session', headers={'X-API-Version': '2.0'})
    assert response.status_code == 400
    assert response.json() == {'message': 'Несовпадение версий API'}
    ok = await server.get('/api/session', headers={'X-API-Version': '1.0'})
    assert ok.status_code == 200
    no_header = await server.get('/api/session')
    assert no_header.status_code == 200


async def test_same_origin_request_passes(server):
    response = await server.post('/api/login', json={'login': 'anna', 'password': 'anna123'},
                                 headers={'Origin': 'http://test'})
    assert response.status_code == 200