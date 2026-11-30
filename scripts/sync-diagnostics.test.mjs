import test from "node:test";
import assert from "node:assert/strict";
import SyncDiagnostics from "../js/sync-diagnostics.js";

const row = (view, label) => view.rows.find(item => item.label === label);

test("empty local state is distinct from an inaccessible local store", () => {
  const view = SyncDiagnostics.build({ online: true, localAvailable: true, localHasData: false });
  assert.equal(row(view, "Локальное хранилище").status, "Пока нет записей");
  assert.equal(view.retryEnabled, true);
});

test("offline mode keeps local data visible and disables retry", () => {
  const view = SyncDiagnostics.build({
    online: false, localAvailable: true, localHasData: true,
    telegramAvailable: true, telegramState: "queued", queued: true
  });
  assert.match(view.summary, /Нет подключения/);
  assert.equal(row(view, "Доступность облака").status, "Нет сети");
  assert.equal(view.retryEnabled, false);
});

test("revision conflict requires an explicit copy check and never looks synced", () => {
  const view = SyncDiagnostics.build({
    online: true, localAvailable: true, localHasData: true,
    telegramAvailable: true, serverSyncState: "paused", pauseReason: "conflict",
    queued: true, serverRevision: 7
  });
  assert.match(view.summary, /разные версии данных/);
  assert.match(row(view, "Ожидающие изменения").status, /конфликт/);
  assert.equal(view.retryLabel, "Проверить конфликт");
  assert.equal(view.retryEnabled, true);
});

test("loading state is described without claiming a successful sync", () => {
  const view = SyncDiagnostics.build({
    online: true, localAvailable: true, serverSyncState: "checking", healthState: "checking"
  });
  assert.match(view.summary, /Проверяем/);
  assert.match(row(view, "Доступность облака").status, /Проверка/);
  assert.doesNotMatch(view.summary, /подтверждена/);
});

test("server and health errors use generic messages without exposing raw error details", () => {
  const view = SyncDiagnostics.build({
    online: true, localAvailable: true, localHasData: true,
    serverSyncState: "error", healthState: "error",
    rawError: "telegram_user_id=12345 secret-token"
  });
  assert.match(view.summary, /Локальная копия сохранена/);
  assert.match(row(view, "Доступность облака").status, /недоступен/);
  assert.doesNotMatch(JSON.stringify(view), /12345|secret-token/);
});

test("expired Telegram authorization is not retried blindly", () => {
  const view = SyncDiagnostics.build({
    online: true, telegramAvailable: true, serverSyncState: "paused",
    pauseReason: "auth", authRequired: true
  });
  assert.equal(view.retryEnabled, false);
  assert.match(view.summary, /снова из бота/);
});
