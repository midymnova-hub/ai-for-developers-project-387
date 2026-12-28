# Календарь звонков
Небольшое веб-приложение для бронирования встреч в календаре в духе Cal.com. Сервис дает возможность Владельцу создавать встречи и публиковать их доступное время, а Пользователю выбирать свободный слот и записываться на звонок без регистрации и авторизации. 

[![hexlet-check](https://github.com/midymnova-hub/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/midymnova-hub/ai-for-developers-project-387/actions)

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

## Возможности

**Владелец календаря:**
- один и известен заранее;
- создаёт типы встреч с названием, описанием и длительностью;
- видит список предстоящих встреч всех типов.

**Гость:**
- без регистрации выбирает тип встречи;
- смотрит календарь на ближайшие 14 календарных дней;
- записывается на свободный слот.

## Правила записи

- Длительность слота равна длительности выбранного типа встречи.
- Шаг доступных стартов — 30 минут.
- Рабочие часы владельца — 09:00–18:00, часовой пояс — Europe/Moscow.
- Окно записи — 14 календарных дней начиная с сегодняшнего дня; окно сдвигается с течением времени.
- Встречи не пересекаются и не накладываются частично, даже если типы встреч разные.
- Следующая встреча может начинаться ровно в момент окончания предыдущей.
- Время окончания встречи должно укладываться в рабочие часы.
- Одно и то же время нельзя занять дважды, в том числе при одновременных запросах: проверка свободного слота и сохранение записи выполняются атомарно.

## Сценарий: от создания типа встречи до появления записи в списке владельца

1. Владелец создаёт тип встречи: название, описание и длительность (например, «Звонок с клиентом» — 30 минут).
3. Сервис сохраняет тип встречи, и он становится доступен гостю для записи.
4. Гость без регистрации выбирает этот тип встречи.
5. Сервис показывает календарь на 14 дней со свободными слотами в рабочие часы владельца.
6. Гость выбирает свободный слот и указывает имя и контакт для связи.
7. Сервис проверяет, что слот ещё не занят (в том числе другим типом встречи), сохраняет запись и помечает время занятым.
8. Владелец открывает список предстоящих встреч и видит новую запись: тип встречи, дату и время, данные гостя.

## Ограничения

- Владелец один и задан заранее; авторизации и личных кабинетов нет.
- Интеграций с внешними календарями нет.
- Данные хранятся только в памяти процесса — подробнее в разделе «Ограничение хранения данных».


## Стек
- **Backend:** goLang
- **Хранение данных:** в памяти процесса.
- **Frontend:** TypeScript + React + Vite.
- **UI:** shadcn/ui
- **Клиентский SDK:** генерируется из OpenAPI через `@hey-api/openapi-ts` 0.99 (плагины `@hey-api/typescript`, `@hey-api/sdk`, fetch-клиент) командой `npx openapi-ts`.
- **Контракт API:** TypeSpec 1.19 (`@typespec/compiler`, `@typespec/http`, `@typespec/openapi3`).
- **Спецификация:** OpenAPI 3.0, генерируется из TypeSpec командой `npx tsp compile .`.


## Установка

Нужен [mise](https://mise.jdx.dev) — версии Go 1.27.5, Node 26.13.0 и pnpm 12.30.1 зафиксированы в `mise.toml` и `mise.lock`.

```bash
git clone https://github.com/midymnova-hub/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise install
mise run setup
```

`mise run setup` устанавливает зависимости backend/frontend/contract и git-хуки.

## Использование

Запуск каркаса локально (два терминала из корня проекта).

Backend (Go, порт 8080 по умолчанию; изменить можно переменной `PORT`):

```bash
cd backend
mise exec -- go run .
# проверка: curl http://localhost:8080/health → {"status":"ok"}
```

Frontend (React + Vite, порт 5173):

```bash
cd frontend
mise exec -- pnpm run dev
# открыть http://localhost:5173
```

Все проверки (формат, линтеры, тесты, E2E):

```bash
mise run check
```

## Деплой

Публичная ссылка: https://ai-for-developers-project-386-production-0dc8e567.up.railway.app

Приложение собирается в один Docker-образ (`Dockerfile`): nginx отдаёт статику frontend и проксирует `/api/` и `/health` на Go backend. Контейнер слушает порт из переменной `PORT` (по умолчанию `80`; на Railway задано `PORT=8080`), backend внутри — `127.0.0.1:8080` (или `8081`, если `PORT=8080`).

Деплой на Railway (через Railway CLI):

```bash
railway login                # вход через браузер (OAuth)
railway link                 # привязать папку к проекту Railway (production)
railway up                   # собрать Dockerfile и задеплоить из текущей папки
railway domain --port 8080   # публичный домен (если ещё не создан)
```

Проверка: `curl https://ai-for-developers-project-386-production-0dc8e567.up.railway.app/health` → `{"status":"ok"}`.

## Подключение MCP-сервера Railway (без секретов)

MCP-сервер хостинга подключается через официальный Railway CLI: OAuth-сессия и токены хранятся только в локальном профиле CLI (`~/.railway/`, вне репозитория). В конфиг агента и проект секреты не попадают — там только команда-прокси `railway mcp`, которая берёт авторизацию из `railway login`.

1. Установить Railway CLI (проверено на версии 5.91.2):

```bash
npm install -g @railway/cli
```

2. Войти через браузер (OAuth; токен сохраняет CLI локально):

```bash
railway login
```

3. Привязать текущую папку к проекту Railway (для команд деплоя и сервиса):

```bash
railway link
```

4. Установить MCP-сервер в конфиг агента (OpenCode). Установщик добавляет в `~/.config/opencode/opencode.json` запись `railway` с командой `railway mcp` — без ключей и токенов:

```bash
railway mcp install --agent opencode
```

5. Перезапустить сессию агента, чтобы сервер появился в списке MCP.

Проверка: `railway whoami` и `opencode mcp list` — сервер `railway` должен быть подключён.

## Работа агента в GitHub (OpenCode)

В репозитории подключён workflow `.github/workflows/opencode.yml`: агент OpenCode запускается из комментария к issue или PR.

- **Запуск:** комментарий, начинающийся с `/oc <запрос>` или `/opencode <запрос>`, от владельца, участника или коллаборатора репозитория (боты игнорируются).
- **Что делает:** ставит OpenCode CLI, выполняет `opencode run` с моделью из переменной `OPENCODE_MODEL` (по умолчанию `opencode/deepseek-v4.1-flash-free`).
- **Комментарии к строкам diff:** workflow также слушает `pull_request_review_comment`; ответ публикуется в тот же thread, агент получает путь к файлу и номер строки.
- **Результат:** ответ агента публикуется комментарием к issue/PR; если комментарий оставлен в PR и файлы изменены, коммит уходит в ветку этого же PR; если в issue — создаётся ветка `opencode/issue-<номер>-<run_id>` и PR в `main`.
- **Секреты и права:** нужен секрет `OPENCODE_API_KEY` (ключ из [opencode.ai/console](https://opencode.ai/console), пространство Hexlet Students) и включённая настройка **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**.
- **Изменение workflow-файлов:** если агент меняет `.github/workflows/*`, нужен fine-grained PAT в секрете `OPENCODE_PAT` с правом `Workflows: Read and write` (и `Contents`, `Pull requests`, `Issues: Read and write`). Без него используется `GITHUB_TOKEN`, и push workflow-файлов будет отклонён.
- **Ошибки:** при сбое `opencode run` текст ошибки из JSON-лога публикуется комментарием к issue и печатается в логе job.
- **Ограничения:** тайм-аут 30 минут, запуски по одному issue выполняются последовательно (`concurrency`), права job — `contents: write`, `issues: write`, `pull-requests: write`.

### Автотриаж новых обращений

Workflow `.github/workflows/opencode-triage.yml` автоматически разбирает новые issue по скиллу `triage` из `.agents/skills/triage/`.

- **Запуск:** событие `issues: [opened]`, только для issue не от бота, созданных пользователем с ролью `OWNER`, `MEMBER` или `COLLABORATOR`.
- **Фильтры:** issue с метками `ready-for-agent`, `ready-for-human`, `needs-triage`, `needs-info` или `wontfix` пропускаются.
- **Что делает:** агент изучает issue и кодовую базу, рекомендует категорию и состояние, перечисляет следующие шаги; итоговый разбор публикуется комментарием к issue с дисклеймером AI-триажа.
- **Ограничения:** код не изменяется, коммиты, ветки и PR не создаются, метки и статус issue workflow не меняет. Изменения рабочей копии, если агент их всё же сделал, отклоняются. Тайм-аут 30 минут, запуски по одному issue выполняются последовательно (`concurrency`).
- **Секреты и права:** нужен секрет `OPENCODE_API_KEY`; права job — `contents: read`, `issues: write`.

### Авторевью pull request

Workflow `.github/workflows/opencode-review.yml` независимо от комментариев запускает ревью изменений в pull request.

- **Запуск:** событие `pull_request` (`opened`, `synchronize`, `reopened`, `ready_for_review`) только для не-draft PR из этого репозитория.
- **Критерии:** агент читает `REVIEW.md` и проверяет соответствие задаче, спецификации и ADR, корректность и регрессии, контракт API/SDK, тесты, безопасность, Conventional Commits и заполненность шаблона PR.
- **Что делает:** смотрит diff PR (`gh pr diff`), изучает кодовую базу и публикует структурированное ревью комментарием к PR с AI-дисклеймером; код не меняет (изменения рабочей копии отклоняются).
- **Права и лимиты:** job — `contents: read`, `pull-requests: write`, `issues: write`; тайм-аут 30 минут; `concurrency` на номер PR с `cancel-in-progress: true` — новый коммит отменяет устаревшее ревью.
- **Предел запусков:** не более 2 авторевью на PR (переопределяется repo variable `OPENCODE_REVIEW_LIMIT`); проверка выполняется до установки OpenCode CLI и вызова модели, при превышении job `review` пропускается.
- **Секреты:** нужен `OPENCODE_API_KEY`; модель задаётся `OPENCODE_MODEL` (по умолчанию `opencode/deepseek-v4.1-flash-free`).

### Утренняя проверка (Morning Check)

Workflow `.github/workflows/morning-check.yml` ежедневно проверяет проект и передаёт отчёт агенту OpenCode.

- **Запуск:** по расписанию `0 6 * * *` (09:00 МСК) и вручную — **Actions → Morning Check → Run workflow** из ветки `main` (`workflow_dispatch`).
- **Проверка:** ставит зависимости `frontend` и `contract`, Playwright Chromium, проверяет `GET $APP_URL/health` (repo variable `APP_URL`) и запускает `mise run check` (формат, линтеры, `jactionlint`, backend/contract/frontend-тесты, E2E).
- **Отчёт:** собирает `setup.log`, `check.log`, `app-health.log`, `metadata.json`, `playwright-report/`, `test-results/` в `reports/morning-check/` и публикует Job Summary. Каталог сохраняется артефактом `morning-check-<run_id>-<run_attempt>` (хранение 14 дней).
- **Агент:** job `report` скачивает отчёт, запускает OpenCode с инструкцией разобрать находки, сохранить вывод в `reports/morning-agent/output.md`, найти существующие issues (`gh issue list --state all`) и создать issue только по новой находке. Повторение ранее исправленной проблемы агент связывает в выводе и новой issue-регрессии с прежней issue и исправляющим PR/коммитом. Отсутствие данных (проверка не запускалась, артефакт отсутствует, `APP_URL` недоступен) помечается отдельно как «нет данных» и не считается подтверждением исправления. Вывод публикуется в Job Summary и сохраняется артефактом `morning-agent-<run_id>-<run_attempt>` (14 дней).
- **Права и лимиты:** job `check` — `contents: read`; job `report` — `contents: read`, `issues: write`; `GH_TOKEN` — `OPENCODE_PAT || GITHUB_TOKEN`; тайм-ауты 15 и 20 минут; `concurrency` `morning-check-${{ github.ref }}` с `cancel-in-progress: false`. Нужны секрет `OPENCODE_API_KEY` и repo variable `APP_URL`.
- **Первый успешный прогон:** [run 52301766595](https://github.com/midymnova-hub/ai-for-developers-project-387/actions/runs/52301766595). Результаты хранятся в разделе **Artifacts** на странице запуска (**Actions → Morning Check → нужный run**): отчёт — артефакт `morning-check-52301766595-1` (`metadata.json`, `check.log`, `setup.log`, `app-health.log`, `playwright-report/`, `test-results/`), вывод агента — артефакт `morning-agent-52301766595-1` (`output.md`).

### Выводы о работе GitHub-агента

- **Что дало эффект:** разделение на job'ы `check` и `report` — отчёт собирается в артефактах и Job Summary, а агент работает с готовым отчётом и не может незаметно изменить код. На ручном запуске [52301766595](https://github.com/midymnova-hub/ai-for-developers-project-387/actions/runs/52301766595) агент подтвердил зелёный статус, не нашёл новых дефектов и не создал дубликатов.
- **Что потребовало уточнений:** назначение workflow (нужна была не авторевью PR, а полная проверка проекта); состав собираемых данных и срок хранения; cron, тайм-аут, права и ограничение параллельных запусков; адрес приложения для `APP_URL`; правило работы с issues — искать открытые и закрытые задачи и заводить issue только по новой находке; выбор токена (`OPENCODE_PAT`, чтобы созданная агентом issue запускала автотриаж).
- **Что изменили в настройках и постановке:** добавили repo variable `APP_URL`; настроили `morning-check.yml` (расписание и ручной запуск, сбор артефактов, Job Summary, job агента с правами `issues: write` и инструкцией сохранять вывод и создавать только новые issues); в `playwright.config.ts` включили CI-репортёры HTML/JUnit и `trace: retain-on-failure`; описание workflow и результаты добавили в README.

## Ограничение хранения данных

Типы встреч и записи хранятся только в памяти процесса (in-memory), без базы данных:

- после перезапуска, редеплоя или повторного пробуждения сервиса на хостинге все типы встреч и записи сбрасываются;
- данные не синхронизируются между экземплярами приложения — сервис должен работать в одном экземпляре;
- постоянное хранение (БД) в проекте не предусмотрено.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
