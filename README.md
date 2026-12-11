# The Game: Hope (часть 1)

2D пиксельная игра с видом сбоку про постапокалипсис. Сейчас это демка (MVP).
Первая часть серии. Репозиторий: `the-game-hope`.

🎮 **Играть:** https://kiparis.github.io/the-game-hope/
🔍 **Превью каждого PR:** ссылка появляется комментарием в самом PR.

## Как устроен проект

```
src/
  scenes/    Phaser-сцены: что видно на экране, ввод, анимации
  core/      Правила игры на чистом TypeScript (без Phaser), покрыты тестами
  content/   Контент в JSON: предметы, тексты. Правится без программирования
  services/  Сохранения, аналитика. Сейчас локальные, потом подменяются на облако
.github/workflows/
  ci.yml       проверка каждого PR: типы, тесты, сборка
  preview.yml  играбельная ссылка-превью для каждого PR
  deploy.yml   публикация игры после слияния в main
```

Главное правило: `core/` никогда не импортирует Phaser. Так логику можно тестировать и перенести на другой движок.

## Управление (пока)

Бег: A D или ← →. Прыжок: Пробел (или W / ↑, если рядом нет лестницы). Лестница: W S или ↑ ↓.
S / ↓ на доске: спрыгнуть вниз. R: заново. Esc: в меню.
На телефоне появляются экранные кнопки (на компьютере их можно включить, добавив `?touch=1` к адресу).

## Уровни в Tiled

Карты лежат в `src/assets/levels/*.json` (формат Tiled JSON), тайлсет-заглушка в `src/assets/tilesets/placeholder.png`.
Открой карту в [Tiled](https://www.mapeditor.org/), правь и сохраняй в тот же файл.

- Слой `background`: декор, сквозь него можно ходить.
- Слой `world`: то, обо что герой ударяется. Что делает тайл, задаёт его свойство `kind`: `solid` (стена/пол), `platform` (доска: запрыгнуть снизу можно), `ladder` (лестница).
- Слой `objects`: точка `spawn`, где появляется герой.

Скорость бега, высота прыжка и прочее: `src/content/hero.json`.

## Запуск на своём компьютере (необязательно)

Нужен Node.js 22+. Код держим в `~/Developer` (не в iCloud-папке Documents).

Склонировать через **GitHub Desktop**: File → Clone Repository → `KipariS/the-game-hope` → Local path: `~/Developer` → Clone.
Или в Терминале:

```bash
mkdir -p ~/Developer && cd ~/Developer
git clone https://github.com/KipariS/the-game-hope.git
cd the-game-hope
```

Дальше:

```bash
npm install      # один раз, ставит зависимости
npm run dev      # игра на http://localhost:5173
npm test         # тесты логики
npm run build    # сборка в папку dist/
```

## Стек

Phaser 4 · TypeScript · Vite · Vitest · GitHub Actions + GitHub Pages
