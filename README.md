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
