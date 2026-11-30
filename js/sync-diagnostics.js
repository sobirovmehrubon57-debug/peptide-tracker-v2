(function attachSyncDiagnostics(root) {
  'use strict';

  function formatTime(value) {
    if (!value) return 'ещё не было';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return 'неизвестно';
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(date);
  }

  function build(snapshot = {}) {
    const online = snapshot.online !== false;
    const localStatus = !snapshot.localAvailable
      ? 'Недоступно'
      : snapshot.localHasData ? 'Записи сохранены на устройстве' : 'Пока нет записей';

    const cloudLabels = {
      queued: 'Ожидает отправки',
      syncing: 'Запись в облако…',
      synced: 'Сохранено в Telegram CloudStorage',
      error: 'Ошибка записи в облако',
      checking: 'Проверка облака…'
    };
    let cloudStatus = !snapshot.telegramAvailable
      ? 'Недоступно в этом режиме'
      : cloudLabels[snapshot.telegramState] || 'Ожидает первой проверки';
    if (!online && snapshot.telegramAvailable) cloudStatus = 'Нет сети';

    let serverStatus;
    if (!online) serverStatus = 'Нет сети';
    else if (snapshot.pauseReason === 'conflict') serverStatus = 'Нужен выбор актуальной копии';
    else if (snapshot.pauseReason === 'auth') serverStatus = 'Повторно откройте Mini App через Telegram';
    else if (snapshot.serverSyncState === 'checking') serverStatus = 'Проверка синхронизации…';
    else if (snapshot.serverSyncState === 'syncing') serverStatus = 'Отправка изменений…';
    else if (snapshot.serverSyncState === 'synced') serverStatus = 'Синхронизация подтверждена';
    else if (snapshot.serverSyncState === 'error') serverStatus = 'Ошибка отправки; локальные записи сохранены';
    else if (snapshot.serverSyncState === 'paused') serverStatus = 'Приостановлена';
    else serverStatus = 'Только локальный режим';

    let healthStatus;
    if (!online) healthStatus = 'Нет сети';
    else if (snapshot.healthState === 'checking') healthStatus = 'Проверка Worker / D1…';
    else if (snapshot.healthState === 'connected') healthStatus = 'Worker доступен, D1 отвечает';
    else if (snapshot.healthState === 'error') healthStatus = 'Worker / D1 недоступен';
    else healthStatus = 'Ещё не проверялись';

    const waiting = Boolean(snapshot.queued || snapshot.pending || snapshot.inFlight || snapshot.dirty);
    let queueStatus = waiting ? 'Есть ожидающие изменения' : 'Очередь пуста';
    let queueDetail = waiting
      ? 'Изменения остаются на устройстве до подтверждения сервером.'
      : 'Новые изменения будут отправлены автоматически при наличии связи.';
    if (snapshot.pauseReason === 'conflict') {
      queueStatus = 'Очередь приостановлена: конфликт версий';
      queueDetail = 'Ничего не перезаписываем автоматически. Повторная проверка покажет выбор копии.';
    } else if (snapshot.pauseReason === 'auth') {
      queueStatus = 'Очередь приостановлена: требуется вход';
      queueDetail = 'Откройте приложение заново через Telegram. Локальные данные не удаляются.';
    }

    let summary = 'Вне Telegram данные доступны только на этом устройстве.';
    let summaryTone = 'neutral';
    if (!online) {
      summary = 'Нет подключения. Новые изменения пока остаются на устройстве.';
      summaryTone = 'warning';
    } else if (snapshot.pauseReason === 'conflict') {
      summary = 'Найдены разные версии данных. Откройте подробности, чтобы продолжить.';
      summaryTone = 'warning';
    } else if (snapshot.pauseReason === 'auth') {
      summary = 'Не удалось подтвердить вход. Закройте приложение и откройте его снова из бота.';
      summaryTone = 'error';
    } else if (snapshot.serverSyncState === 'error' || snapshot.healthState === 'error') {
      summary = 'Не удалось подтвердить сохранение. Локальная копия сохранена.';
      summaryTone = 'warning';
    } else if (waiting) {
      summary = 'Сохраняем последние изменения…';
      summaryTone = 'warning';
    } else if (snapshot.serverSyncState === 'checking' || snapshot.healthState === 'checking') {
      summary = 'Проверяем сохранение…';
      summaryTone = 'neutral';
    } else if (snapshot.serverSyncState === 'synced') {
      summary = 'Все изменения сохранены.';
      summaryTone = 'success';
    }

    const serverRevision = Number.isSafeInteger(Number(snapshot.serverRevision))
      ? Number(snapshot.serverRevision) : 0;
    const serverDetail = 'Последняя успешная синхронизация: ' + formatTime(snapshot.serverLastSuccessAt) +
      (serverRevision ? ' · версия ' + serverRevision : '');
    const cloudDetail = 'Последняя успешная запись: ' + formatTime(snapshot.cloudLastSuccessAt);
    const retryEnabled = online && !snapshot.authRequired && !snapshot.inFlight;

    return {
      summary,
      summaryTone,
      retryEnabled,
      retryLabel: snapshot.pauseReason === 'conflict'
        ? 'Проверить конфликт'
        : snapshot.telegramAvailable ? 'Повторить синхронизацию' : 'Проверить Worker / D1',
      rows: [
        { label: 'Локальное хранилище', status: localStatus, detail: 'Личные записи и настройки не показываются на этой панели.', tone: snapshot.localAvailable ? 'success' : 'error' },
        { label: 'Telegram CloudStorage', status: cloudStatus, detail: cloudDetail, tone: snapshot.telegramState === 'error' ? 'warning' : 'neutral' },
        { label: 'Worker / D1', status: healthStatus, detail: 'Проверка доступности сервера не читает пользовательские записи.', tone: snapshot.healthState === 'connected' ? 'success' : snapshot.healthState === 'error' ? 'warning' : 'neutral' },
        { label: 'Серверная синхронизация', status: serverStatus, detail: serverDetail, tone: snapshot.pauseReason ? 'warning' : snapshot.serverSyncState === 'error' ? 'warning' : snapshot.serverSyncState === 'synced' ? 'success' : 'neutral' },
        { label: 'Очередь синхронизации', status: queueStatus, detail: queueDetail, tone: snapshot.pauseReason ? 'warning' : waiting ? 'warning' : 'neutral' }
      ]
    };
  }

  const api = Object.freeze({ build, formatTime });
  root.PT_SYNC_DIAGNOSTICS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
