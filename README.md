# University Backup System

Комплексная система резервного копирования и восстановления базы данных университета на PostgreSQL с веб-интерфейсом для управления.

## 🚀 Возможности

### Система резервного копирования
- ✅ **Логические дампы** (pg_dump/pg_restore) для схем и таблиц
- ✅ **Физические бэкапы** (pg_basebackup) с поддержкой WAL-архивации
- ✅ **Point-in-Time Recovery (PITR)** - восстановление до любой точки времени
- ✅ **Автоматическое расписание** резервного копирования (cron)
- ✅ **Политика хранения** с автоматической ротацией старых бэкапов
- ✅ **Проверка целостности** бэкапов (checksums)
- ✅ **Шифрование** бэкапов (AES-256/GPG)
- ✅ **Dry-run режим** для тестирования восстановления
- ✅ **Мониторинг и статистика** операций резервного копирования

### Управление учебной частью
- ✅ **CRUD** для студентов, групп, предметов и оценок
- ✅ **Поиск и фильтрация** данных
- ✅ **Валидация** на клиенте и сервере
- ✅ **Аудит логи** всех операций

### Безопасность
- ✅ **JWT аутентификация** с refresh tokens
- ✅ **RBAC** (Role-Based Access Control): superadmin, sysadmin, admin, teacher, student
- ✅ **Bcrypt** хеширование паролей
- ✅ **Rate limiting** для API
- ✅ **Helmet.js** для защиты HTTP заголовков
- ✅ **CORS** конфигурация
- ✅ **Отдельный пользователь БД** с минимальными правами для бэкапов

## 📋 Технический стек

### Backend
- **Node.js** v18+ с Express.js
- **PostgreSQL** 15 с WAL архивацией
- **JWT** для аутентификации
- **Winston** для логирования
- **Node-cron** для планирования задач

### Frontend
- **React** 18 с JSX
- **Vite** для сборки
- **Axios** для HTTP запросов
- **React Router** v6
- **React Hot Toast** для уведомлений
- **Lucide React** для иконок
- **date-fns** для работы с датами

### DevOps
- **Docker** & Docker Compose
- **GitHub Actions** для CI/CD
- **pgAdmin** для управления БД (опционально)

## 🛠️ Установка и запуск

### Требования
- Node.js 18+
- Docker и Docker Compose
- Git

### Быстрый старт

1. **Клонировать репозиторий**
```bash
git clone <repository-url>
cd windsurf-project
```

2. **Создать .env файл**
```bash
cp .env.example .env
# Отредактируйте .env и установите безопасные пароли
```

3. **Запустить через Docker Compose**
```bash
# Запустить все сервисы
docker-compose up -d

# Просмотр логов
docker-compose logs -f

# Остановить сервисы
docker-compose down
```

4. **Или запустить локально**
```bash
# Установить зависимости
npm run install-all

# Запустить PostgreSQL (если не используете Docker)
# Создать базу данных и выполнить миграции

# Запустить backend (терминал 1)
cd backend
npm run dev

# Запустить frontend (терминал 2)
cd frontend
npm start
```

### Доступ к приложению

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:3001/api
- **pgAdmin:** http://localhost:5050 (если включен)
- **Health Check:** http://localhost:3001/health

### Учетные данные по умолчанию

- **Superadmin:** admin / Admin123!
- **Sysadmin:** sysadmin / Admin123!
- **Teacher:** teacher1 / Admin123!

## 📊 Структура базы данных

### Основные таблицы

> **Оптимизированная структура:** Таблица `students` объединена с `users` для упрощения запросов и устранения избыточности.

#### `users`
Хранит всех пользователей системы с ролевым доступом и встроенными данными студентов.
```sql
id, username, email, password_hash, role, created_at, updated_at, last_login, is_active,
student_number UNIQUE, group_id → groups.id, birthdate, enrollment_date
```

#### `groups`
Учебные группы.
```sql
id, name UNIQUE, year, created_at
```

#### `subjects`
Предметы и их преподаватели.
```sql
id, name, code UNIQUE, teacher_user_id → users.id, credits, description
```

#### `grades`
Оценки студентов с прямой ссылкой на пользователя.
```sql
id, user_id → users.id, subject_id → subjects.id, date, grade, type, comment
```

#### `backups`
Метаданные всех операций резервного копирования.
```sql
id, started_at, finished_at, type, path, size, status, checksum, 
initiated_by → users.id, wal_start_lsn, wal_end_lsn, encrypted
```

#### `restore_operations`
История операций восстановления.
```sql
id, backup_id → backups.id, initiated_by → users.id, started_at, 
finished_at, status, target_time, is_dry_run, success
```

#### `audit_log`
Аудит всех критических операций.
```sql
id, user_id, action, table_name, record_id, old_values, new_values, 
ip_address, created_at
```

## 🔧 Конфигурация PostgreSQL для PITR

Файл `database/postgresql.conf` уже настроен для резервного копирования:

```ini
wal_level = replica
archive_mode = on
archive_command = 'test ! -f /wal_archive/%f && cp %p /wal_archive/%f'
max_wal_senders = 3
wal_keep_size = 1GB
```

## 📝 API Endpoints

### Аутентификация
- `POST /api/auth/login` - Вход в систему
- `POST /api/auth/logout` - Выход
- `POST /api/auth/register` - Регистрация
- `GET /api/auth/profile` - Получить профиль
- `PUT /api/auth/profile` - Обновить профиль

### Резервное копирование
- `GET /api/backups` - Список всех бэкапов
- `GET /api/backups/:id` - Детали бэкапа
- `POST /api/backups/logical` - Создать логический дамп
- `POST /api/backups/physical` - Создать физический бэкап
- `POST /api/backups/:id/verify` - Проверить бэкап
- `DELETE /api/backups/:id` - Удалить бэкап
- `GET /api/backups/stats/overview` - Статистика

### Восстановление
- `GET /api/restore` - История восстановлений
- `POST /api/restore/logical` - Восстановить из дампа
- `POST /api/restore/pitr` - PITR восстановление

### CRUD операции
- `/api/students` - Управление студентами
- `/api/groups` - Управление группами
- `/api/subjects` - Управление предметами
- `/api/grades` - Управление оценками
- `/api/users` - Управление пользователями

## 🧪 Тестирование

```bash
# Backend тесты
cd backend
npm test

# Frontend тесты
cd frontend
npm test

# Тестовое восстановление (dry-run)
curl -X POST http://localhost:3001/api/restore/logical \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"backupId": 1, "isDryRun": true}'
```

## 🔐 Безопасность

### Рекомендации для production

1. **Измените все пароли** в .env файле
2. **Настройте TLS/SSL** для PostgreSQL и веб-сервера
3. **Используйте надежный JWT_SECRET** (минимум 32 символа)
4. **Включите шифрование бэкапов** (GPG или AES-256)
5. **Настройте firewall** и ограничьте доступ к портам
6. **Регулярно обновляйте** зависимости
7. **Храните бэкапы** на отдельном сервере или S3
8. **Настройте мониторинг** и оповещения

## 📈 Мониторинг

### Метрики для отслеживания
- ✅ Успешность бэкапов (success rate)
- ✅ Время выполнения бэкапов
- ✅ Размер бэкапов и тенденции роста
- ✅ Статус WAL архивации
- ✅ Свободное место на диске
- ✅ Количество неудачных бэкапов

### Настройка оповещений
Отредактируйте `.env` для настройки уведомлений:
```env
# Telegram
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_app_password
```

## 🔄 PITR (Point-in-Time Recovery)

### Как выполнить PITR

1. **Создайте физический бэкап**
```bash
curl -X POST http://localhost:3001/api/backups/physical \
  -H "Authorization: Bearer YOUR_TOKEN"
```

2. **Выполните dry-run восстановления**
```bash
curl -X POST http://localhost:3001/api/restore/pitr \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "backupId": 1,
    "targetTime": "2024-01-15T10:30:00Z",
    "isDryRun": true
  }'
```

3. **Следуйте инструкциям** из ответа API для ручного восстановления

## 🐛 Troubleshooting

### Проблема: Бэкап не создается
**Решение:** Проверьте права доступа к директориям `/backups` и `/wal_archive`

### Проблема: WAL архивация не работает
**Решение:** Убедитесь что `archive_command` настроен и директория `/wal_archive` доступна

### Проблема: Не могу войти в систему
**Решение:** Проверьте что база данных инициализирована и пользователь `admin` создан

### Проблема: Frontend не подключается к backend
**Решение:** Проверьте CORS настройки в `backend/src/config/config.js`

## 📚 Дополнительная информация

### Планировщик задач
Автоматические бэкапы настраиваются через cron expression в `.env`:
```env
BACKUP_SCHEDULE_CRON=0 2 * * *  # Каждый день в 2:00
```

### Политика хранения
По умолчанию бэкапы хранятся 30 дней. Изменить можно в `.env`:
```env
BACKUP_RETENTION_DAYS=30
```

### Логи
- Backend логи: `backend/logs/`
- PostgreSQL логи: в Docker контейнере
- Audit логи: в таблице `audit_log`

## 🤝 Разработка

### Добавление новых функций
1. Создайте новую ветку: `git checkout -b feature/new-feature`
2. Внесите изменения
3. Добавьте тесты
4. Создайте Pull Request

### Структура проекта
```
windsurf-project/
├── backend/              # Node.js backend
│   ├── src/
│   │   ├── config/      # Конфигурация
│   │   ├── controllers/ # API контроллеры
│   │   ├── middleware/  # Express middleware
│   │   ├── routes/      # API маршруты
│   │   ├── services/    # Бизнес-логика
│   │   └── utils/       # Утилиты
│   └── package.json
├── frontend/            # React frontend
│   ├── src/
│   │   ├── components/  # React компоненты
│   │   ├── context/     # Context API
│   │   ├── pages/       # Страницы приложения
│   │   └── App.jsx
│   └── package.json
├── database/            # SQL схемы и конфигурация
│   ├── init/           # Инициализация БД
│   └── postgresql.conf # PostgreSQL настройки
├── docker-compose.yml   # Docker конфигурация
└── README.md           # Документация
```

## 📄 Лицензия

MIT License

## 👥 Авторы

University Backup System - Система резервного копирования БД университета

---

**Важно:** Это система для учебных целей. Для production использования требуется дополнительная настройка безопасности и тестирование.
