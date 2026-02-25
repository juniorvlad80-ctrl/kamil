# Инструкция по запуску проекта University Backup System

## Содержание
1. [Требования](#требования)
2. [Установка PostgreSQL](#установка-postgresql)
3. [Настройка базы данных](#настройка-базы-данных)
4. [Установка зависимостей](#установка-зависимостей)
5. [Конфигурация](#конфигурация)
6. [Запуск приложения](#запуск-приложения)
7. [Проверка работоспособности](#проверка-работоспособности)
8. [Устранение проблем](#устранение-проблем)

---

## Требования

| Программа | Версия | Как проверить |
|-----------|--------|---------------|
| Node.js | >= 18.0.0 | `node -v` |
| npm | >= 9.0.0 | `npm -v` |
| PostgreSQL | >= 15 | `psql --version` |

---

## Установка PostgreSQL

### Вариант 1: Официальный установщик

1. Скачайте PostgreSQL с официального сайта: https://www.postgresql.org/download/windows/
2. Запустите установщик
3. Выберите компоненты: PostgreSQL Server, pgAdmin 4, Command Line Tools
4. Установите пароль для суперпользователя `postgres` (запомните его!)
5. Оставьте порт по умолчанию: `5432`
6. Завершите установку

### Вариант 2: Через Chocolatey (если установлен)

```powershell
choco install postgresql
```

### Вариант 3: Через Scoop

```powershell
scoop bucket add extras
scoop install postgresql
```

### Проверка установки

Откройте командную строку или PowerShell и выполните:

```bash
psql --version
```

Должно вывести что-то вроде: `psql (PostgreSQL) 15.x`

---

## Настройка базы данных

### Шаг 1: Откройте psql от имени суперпользователя

```bash
psql -U postgres
```

Введите пароль, который вы задали при установке PostgreSQL.

### Шаг 2: Создайте пользователя и базу данных

Выполните следующие SQL-команды:

```sql
-- Создание пользователя
CREATE USER university_admin WITH PASSWORD 'change_this_password';

-- Создание базы данных
CREATE DATABASE university_db OWNER university_admin;

-- Предоставление прав
GRANT ALL PRIVILEGES ON DATABASE university_db TO university_admin;

-- Выход из psql
\q
```

### Шаг 3: Примените миграции

В корневой директории проекта выполните:

```bash
# Основная схема БД
psql -U university_admin -d university_db -f database/init/01-init.sql

# Начальные данные (если есть)
psql -U university_admin -d university_db -f database/init/02-seed-data.sql
```

При запросе введите пароль: `change_this_password`

### Шаг 4: Создайте пользователя для бэкапов (опционально)

```bash
psql -U postgres
```

```sql
CREATE ROLE backup_user WITH LOGIN PASSWORD 'change_backup_password' REPLICATION;
GRANT CONNECT ON DATABASE university_db TO backup_user;
GRANT USAGE ON SCHEMA public TO backup_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_user;
GRANT pg_read_all_data TO backup_user;
\q
```

---

## Установка зависимостей

Откройте терминал в корневой директории проекта и выполните:

```bash
# Установка зависимостей корневого проекта
npm install

# Установка зависимостей backend
cd backend
npm install
cd ..

# Установка зависимостей frontend
cd frontend
npm install
cd ..
```

Или одной командой:

```bash
npm run install-all
```

---

## Конфигурация

### Шаг 1: Проверьте файл .env в корне проекта

Файл `.env` должен содержать:

```env
# Database Configuration
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=university_db
POSTGRES_USER=university_admin
POSTGRES_PASSWORD=change_this_password

# Backup User (restricted permissions)
BACKUP_USER=backup_user
BACKUP_PASSWORD=change_backup_password

# Application
NODE_ENV=development
PORT=3002

# JWT Configuration
JWT_SECRET=change_this_to_secure_random_string_min_32_chars
JWT_EXPIRE=24h
JWT_REFRESH_EXPIRE=7d

# Backup Configuration
BACKUP_PATH=./backups
WAL_ARCHIVE_PATH=./wal_archive
BACKUP_RETENTION_DAYS=30
BACKUP_SCHEDULE_CRON=0 2 * * *

# Security
BCRYPT_ROUNDS=12
SESSION_SECRET=change_this_session_secret
CORS_ORIGIN=http://localhost:3000
```

### Шаг 2: Проверьте файл backend/.env

```env
# Database Configuration
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=university_db
POSTGRES_USER=university_admin
POSTGRES_PASSWORD=change_this_password

# Application
NODE_ENV=development
PORT=3001

# JWT Configuration
JWT_SECRET=change_this_to_secure_random_string_min_32_chars
JWT_EXPIRE=24h
JWT_REFRESH_EXPIRE=7d

# Backup Configuration
BACKUP_PATH=./backups
WAL_ARCHIVE_PATH=./wal_archive

# Security
CORS_ORIGIN=http://localhost:3000
```

### Важные настройки

- **PORT** в `backend/.env` — порт backend сервера (по умолчанию 3001)
- **CORS_ORIGIN** — должен совпадать с адресом frontend (по умолчанию http://localhost:3000)
- **JWT_SECRET** — рекомендуется изменить на случайную строку из 32+ символов

---

## Запуск приложения

### Вариант 1: В двух терминалах (рекомендуется для разработки)

**Терминал 1 — Backend:**
```bash
cd backend
npm run dev
```

**Терминал 2 — Frontend:**
```bash
cd frontend
npm start
```

### Вариант 2: Одной командой из корня

```bash
npm run dev
```

Это запустит и backend, и frontend параллельно через `concurrently`.

### Вариант 3: Продакшн режим

```bash
# Сборка frontend
cd frontend
npm run build

# Запуск backend
cd ../backend
npm start
```

---

## Проверка работоспособности

### Backend

Откройте в браузере: http://localhost:3001/health

Или выполните в терминале:

```bash
curl http://localhost:3001/health
```

Должен вернуться JSON-ответ о состоянии сервера.

### Frontend

Откройте в браузере: http://localhost:3000

Должна открыться страница входа в систему.

### Вход в систему

Используйте учетные данные по умолчанию:

| Роль | Логин | Пароль |
|------|-------|--------|
| Superadmin | admin | Admin123! |
| Sysadmin | sysadmin | Admin123! |
| Teacher | teacher1 | Admin123! |

---

## Адреса приложения

| Сервис | Адрес |
|--------|-------|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:3001/api |
| Health Check | http://localhost:3001/health |

---

## Устранение проблем

### Проблема: "psql не найден"

**Решение:** Добавьте PostgreSQL в переменную PATH:
1. Найдите путь к PostgreSQL (обычно `C:\Program Files\PostgreSQL\15\bin`)
2. Откройте "Изменение системных переменных среды"
3. Нажмите "Переменные среды"
4. В "Системные переменные" найдите `Path`
5. Добавьте путь к папке `bin` PostgreSQL

### Проблема: "Connection refused" к PostgreSQL

**Решение:**
1. Проверьте, что служба PostgreSQL запущена:
   - Win + R → `services.msc`
   - Найдите "postgresql-x64-15"
   - Убедитесь, что статус "Выполняется"
   
2. Проверьте порт:
   ```bash
   netstat -an | findstr 5432
   ```

### Проблема: "FATAL: password authentication failed"

**Решение:**
1. Проверьте пароль в файле `.env`
2. Сбросьте пароль пользователя:
   ```bash
   psql -U postgres
   ```
   ```sql
   ALTER USER university_admin WITH PASSWORD 'new_password';
   ```

### Проблема: "database university_db does not exist"

**Решение:** Создайте базу данных заново:
```bash
psql -U postgres
```
```sql
CREATE DATABASE university_db OWNER university_admin;
\q
```

### Проблема: Frontend не подключается к Backend

**Решение:**
1. Проверьте, что backend запущен на порту 3001
2. Проверьте настройку `CORS_ORIGIN` в `backend/.env`
3. Очистите кэш браузера (Ctrl + Shift + Delete)

### Проблема: "Module not found"

**Решение:** Переустановите зависимости:
```bash
rm -rf node_modules
npm install
cd backend
rm -rf node_modules
npm install
cd ../frontend
rm -rf node_modules
npm install
```

### Проблема: Порт занят

**Решение:** Найдите и завершите процесс:
```bash
# Для порта 3001
netstat -ano | findstr :3001
taskkill /PID <PID> /F

# Для порта 3000
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

---

## Краткая шпаргалка

```bash
# 1. Создать БД
psql -U postgres -c "CREATE USER university_admin WITH PASSWORD 'change_this_password';"
psql -U postgres -c "CREATE DATABASE university_db OWNER university_admin;"

# 2. Применить миграции
psql -U university_admin -d university_db -f database/init/01-init.sql
psql -U university_admin -d university_db -f database/init/02-seed-data.sql

# 3. Установить зависимости
npm run install-all

# 4. Запустить (в разных терминалах)
cd backend && npm run dev
cd frontend && npm start

# Готово! Откройте http://localhost:3000
# Логин: admin / Admin123!
```

---

## Дополнительная информация

- Полная документация: [README.md](README.md)
- Быстрый старт: [QUICKSTART.md](QUICKSTART.md)
- Структура API: см. раздел "API Endpoints" в README.md
