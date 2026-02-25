# Быстрый старт

## Запуск за 5 минут

### 1. Клонировать и настроить

```bash
cd "c:\Users\sipat\Documents\Проект Камиль\CascadeProjects\windsurf-project"

# Скопировать .env файл
copy .env.example .env
```

### 2. Запустить через Docker

```powershell
# Запустить все сервисы
docker-compose up -d

# Проверить статус
docker-compose ps

# Просмотреть логи
docker-compose logs -f
```

### 3. Открыть приложение

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:3001/api
- **Health Check:** http://localhost:3001/health

### 4. Войти в систему

**Логин:** admin  
**Пароль:** Admin123!

## Основные команды

```powershell
# Остановить сервисы
docker-compose down

# Перезапустить
docker-compose restart

# Просмотр логов backend
docker-compose logs backend

# Просмотр логов PostgreSQL
docker-compose logs postgres

# Выполнить команду в контейнере
docker-compose exec backend npm test
docker-compose exec postgres psql -U university_admin -d university_db
```

## Создание бэкапа через API

```powershell
# Получить токен (сохраните его)
curl -X POST http://localhost:3001/api/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"username\": \"admin\", \"password\": \"Admin123!\"}'

# Создать логический бэкап
curl -X POST http://localhost:3001/api/backups/logical `
  -H "Authorization: Bearer YOUR_TOKEN" `
  -H "Content-Type: application/json" `
  -d '{\"compress\": true}'

# Создать физический бэкап
curl -X POST http://localhost:3001/api/backups/physical `
  -H "Authorization: Bearer YOUR_TOKEN" `
  -H "Content-Type: application/json" `
  -d '{\"encrypt\": false}'

# Список бэкапов
curl http://localhost:3001/api/backups `
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Решение проблем

### Порты заняты
```powershell
# Проверить какие порты используются
netstat -ano | findstr :3000
netstat -ano | findstr :3001
netstat -ano | findstr :5432
```

### Пересоздать контейнеры
```powershell
docker-compose down -v
docker-compose up -d --build
```

### Очистить данные PostgreSQL
```powershell
docker-compose down -v
docker volume rm windsurf-project_postgres_data
docker-compose up -d
```

### Проверить логи ошибок
```powershell
# Backend логи
docker-compose logs backend --tail=100

# PostgreSQL логи
docker-compose logs postgres --tail=100
```

## Доступ к базе данных

### Через Docker
```powershell
docker-compose exec postgres psql -U university_admin -d university_db
```

### Через pgAdmin (опционально)
```powershell
# Включить pgAdmin в docker-compose
docker-compose --profile tools up -d pgadmin

# Открыть http://localhost:5050
# Email: admin@university.edu
# Password: admin
```

## Следующие шаги

1. ✅ Измените пароли в `.env` файле
2. ✅ Создайте первый бэкап через веб-интерфейс
3. ✅ Протестируйте восстановление в dry-run режиме
4. ✅ Настройте автоматическое расписание бэкапов
5. ✅ Ознакомьтесь с полной документацией в README.md
