# PROGRESS — Sweet Atelier 3D viewer

## Состояние (финализация)
- Ветка `feature/photorealistic-cake-3d` → финальная ветка `feature/cake-3d-final`.
- Все тесты зелёные: 45 unit + 35 e2e = 80/80.
- Шоколадные подтёки переделаны в тейдропы (`buildDripGeometry`, ExtrudeGeometry):
  верх вдавливается в бортик глазури (y≈H-0.5, ниже кромки H-0.66), радиальный тыл
  вдавлен в торт (R−depth/2), грань выступает — нет плавающих элементов и швов;
  вариативность длины/ширины, hero-капли длиннее; старые капсулы/`drip-blob` удалены.
  Добавлены юнит-тесты (`buildDripGeometry`, `buildGlazeGroup`).
- Скриншоты: `tools/visual-review.mjs` → `visual-review/` (в .gitignore).
  6 конфигураций × 4 ракурса + разрез. Визуальную оценку делает внешний
  мультимодальный ревьюер (модель не читает изображения).

## Аудит (завершён)
- Изучены `constructor.html`, `constructor.js`, `data.js`, все модули `cake3d`, Three vendor, CSS.
- Исправленные дефекты движка:
  - `cake-builder.js`: ярусы с `BOARD_TOP=0.58`, нижний бордюр вне подложки;
    `disposeObject3D` больше не уничтожает общие геометрии/материалы (skip-наборы);
    disposer учитывает shared.
  - `materials.js`: клоны текстур освобождаются при dispose материала.
  - `export.js`: импортирован `THREE.Vector2`.
  - `lighting.js`: low-профиль переключается на BasicShadowMap.
  - `viewer.js`: `exportFilename` использует `pendingConfig` (fallback-экспорт SVG
    получал корректное имя с размером); fallback-путь экспорта инкрементит счётчик `exports`.
  - `chocolate-drip.js`: тейдроп-подтёки вместо капсул (см. выше).

## Тесты
- `node --test tests/unit/` → 45 pass.
- `node --test tests/e2e/` → 35 pass (конфигурации/мобайл/качество+pixelRatio в двух DPI,
  fallback, полный flow: вращение, разрез, экспорт PNG, 20 циклов, recovery WebGL).
- Нет утечек: 100 циклов A→B→A, счётчики конфигурации A стабильны относительно прогретого baseline.
- `visual-review/` и `tests/e2e/.artifacts/` в .gitignore.

## Журнал
- Этап 1 (аудит+движок+интеграция+тесты): завершён.
- Этап 2 (визуальная итерация): подтёки → тейдропы; скриншоты в visual-review/.
- Этап 3 (финализация): ветка feature/cake-3d-final, коммит, push.
