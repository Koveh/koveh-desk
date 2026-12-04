# koveh-desk

Менеджер компьютера для программиста. Один стол: keep-awake, сжатие PDF/фото, настройки под следующие тулзы.

Бесплатно и с открытым кодом. Что это и зачем: [docs/ABOUT.md](docs/ABOUT.md). Новая страница — один файл: [docs/ADDING-A-PAGE.md](docs/ADDING-A-PAGE.md). Как участвовать: [CONTRIBUTING.md](CONTRIBUTING.md). Проверка: `npm run check`.

Стек как у Uniqa screen translator: **Electron + Next.js 14 + React 18 + Tailwind**. Не Tauri.

Окно: **Koveh Desk**. Chrome как у системных настроек Apple. Wordmark и крем `#F8F4DF` — с koveh.com (Geist SemiBold). Качество и пресеты — Interior `SliderDetents`.

## Установка

```bash
curl -fsSL https://raw.githubusercontent.com/Koveh/koveh-desk/main/scripts/install.sh | bash
```

Или скачать `Koveh-Desk-mac-arm64.dmg` в [Releases](https://github.com/Koveh/koveh-desk/releases/latest) и перетащить в Applications. Подробно: [docs/INSTALL.md](docs/INSTALL.md). Mac на Apple silicon, macOS 15+.

Новая версия: поднять `version` в `package.json`, затем `git tag vX.Y.Z && git push origin vX.Y.Z` — GitHub соберёт `.app` и выложит релиз. Локально: `npm run release:mac`.

## Запуск

Двойной клик: `~/Desktop/Koveh Desk.app` → symlink на `~/Applications/Koveh Desk.app`.

Это **production** Electron: грузит static `out/` через `loadFile`, без Next dev, без localhost:3000, без wait-on.

```bash
cd ~/Documents/GitHub/koveh-desk
npm install
brew install ghostscript   # если `gs` нет — PDF compress
npm run pack               # out/ + dist/mac/Koveh Desk.app + Applications + Desktop
```

Пакет: `dist/mac/Koveh Desk.app`. Dev UI по-прежнему: `npm run dev` (Next на `127.0.0.1:3000`). `npm run build:next` — static export через Next, если `node_modules` не в iCloud dataless.

## Checklist

- [x] Production `.app` без `npm run dev`
- [x] Desktop ярлык открывает packaged app
- [x] Keep-awake / compress / settings через IPC offline
- [ ] GigaAM on-device (RU), только если явно включить

## Сейчас

- [x] Keep-awake: NoDisplaySleep плюс idle/system/disk. Включается снова при запуске Desk, если было включено.
- [x] Сжатие jpeg/png/webp/heic (`sips`) и PDF (`gs` / Ghostscript).
- [x] Settings: prefs.json, список будущих тулзов.
- [x] Gaze: TF.js Face Mesh офлайн из `mp-cache` (MediaPipe face — фолбэк, руки — MediaPipe). Human/WebGazer и др. удалены.
- [x] Gaze-модель: ridge по радужке + позе головы, сэмплы копятся в `Application Support/koveh-desk/gaze/samples.json`. Train ⌃⌥T, Calibrate ⌃⌥C, коррекция ⌃⌥R, пауза ⌃⌥G.
- [x] Курсор двигается взглядом, щипок = клик, средний палец = ПКМ, удержание щипка = скролл. Щипок нормирован на размер ладони, курсор ведёт центр ладони (не дёргается при щипке). `node scripts/check-gaze-model.js` — самопроверка.
- [x] Apple-chrome + Interior detents на таймере, quality, ширине, PDF preset.
- [x] Speech: read aloud. Пять моделей уже на Mac — Neural (Yelena, Nora), Compact, System, Eloquence, Classic. Без скачивания.
- [x] Иконка в строке меню: бот без плитки. Клик — открыть Desk, awake, gaze, прочитать буфер, выйти.
- [x] System: легенда памяти и график расхода за 1 ч / 6 ч / 24 ч. Точка каждые 30 секунд, пока Desk запущен. То же для диска.
- [x] System: Happ (VPN включён, трафик in/out), Claude (% окна и недели), Cursor (тариф). Остаток Cursor в файлах Mac нет.
- [x] Fathom: список сохранённых встреч. Send кладёт mp4 и текст (ссылка на звонок и share) в Koveh Drop. Новые, после включения, уходят сами. Старые — кнопкой Send.
- [x] Layout: чужая раскладка (ЙЦУКЕН ↔ QWERTY) и мгновенный ⌃Space. Выделение — ⌃⌥L.
- [x] Chat: актуальные модели (GPT-6.2 Astra / Sol, GPT-6.1 Terra, GPT-6 Luna, Claude Fable 5.2 / Opus 5.5 / Sonnet 5.5 / Haiku 5.5, Grok 4.7). Берётся та, для которой ключ уже есть.
- [x] Clipboard: полная история копий. Последние 50 без пароля, старше — Touch ID или пароль Mac.
- [x] Board: доска как Miro, сохраняется сразу в `~/Documents/Koveh Desk/Boards`.
- [x] Write: Markdown, Write / Split / Preview (⌘P), ⌘B ⌘I ⌘K ⌘E, списки продолжаются по Enter, Zen ⌘⇧F, Send to Drop.
- [x] Work: Jira (мои открытые задачи), Notion (страницы, расшаренные интеграции), Bitbucket (мои PR и ждущие моего ревью). Только чтение, токены в Keychain.
- [x] Translate: перевод области (⌃⌘7) или всего экрана (⌃⌘8). Текст читает Apple Vision на Mac; переводит Apple Translation (офлайн, язык скачивается в System Settings) или ИИ по ключу из Chat. Выключено, пока не включишь; помощник компилируется при первом включении.
- [x] Prompts: библиотека промптов в `~/Documents/Koveh Desk/Prompts`. Copy, Paste into app, свой глобальный шорткат на каждый. `{{clipboard}}` подставляет буфер.
- [x] API-ключи — в Settings.
- [x] Страницы регистрируются сами (`scripts/static-ui/pages.js`), ядро не трогаем.

## Потом

- [ ] GigaAM on-device (RU), только если явно включить.
- [ ] Parakeet, не вместе с GigaAM.
- [ ] Мониторинг процессов / GPU.
- [ ] Перевод PDF без тяжёлого стека.
- [x] Gaze: dwell-click (опция), drag щипком (большой + средний, держать), double-click, скролл по двум осям.
- [ ] Gaze: head nod/shake.

## Заметки со машины

- Uniqa: `Documents/GitHub/Uniqa/ScreenTranslationOmniparser/omniparser-electron`.
- ZZZ.app нет. Есть `caffeinate` и след `~/.las.*` (pmset). Не удаляли.
- Type.app = GigaType. Не стартуем.
