"use client";

import { useState } from "react";

import { copy } from "@/lib/copy";
import { requestNotificationPermission, type NotificationAvailability } from "@/lib/notifications";
import { BREAK_MODES, LIMITS, type BreakMode, type Settings } from "@/lib/settings";
import type { useSettings } from "@/lib/useSettings";

import { Panel } from "./Panel";

// Settings パネル: 休憩中の音楽、音量、チャイム、ブラウザ通知。

type Props = {
  id: string;
  open: boolean;
  settings: Settings;
  update: ReturnType<typeof useSettings>[1];
};

export function SettingsPanel({ id, open, settings, update }: Props) {
  const t = copy.settingsPanel;
  const [notificationProblem, setNotificationProblem] = useState<
    Exclude<NotificationAvailability, "granted"> | null
  >(null);

  async function toggleNotifications(on: boolean) {
    if (!on) {
      update({ notifications: false });
      return;
    }
    // オンにするのは、ブラウザが許可したときだけ
    const result = await requestNotificationPermission();
    setNotificationProblem(result === "granted" ? null : result);
    update({ notifications: result === "granted" });
  }

  return (
    <Panel id={id} title={t.title} open={open}>
      <label className="panel-row">
        <span>{t.breakMode}</span>
        <select
          className="field"
          value={settings.breakMode}
          onChange={(e) => update({ breakMode: e.target.value as BreakMode })}
        >
          {BREAK_MODES.map((m) => (
            <option key={m} value={m}>
              {t.breakModes[m]}
            </option>
          ))}
        </select>
      </label>

      <label className="panel-row">
        <span>{t.volume}</span>
        <input
          type="range"
          className="max-w-[200px] flex-1"
          min={LIMITS.volume.min}
          max={LIMITS.volume.max}
          step={LIMITS.volume.step}
          value={settings.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
        />
      </label>

      <label className="panel-row cursor-pointer">
        <span>{t.chime}</span>
        <input
          type="checkbox"
          checked={settings.chime}
          onChange={(e) => update({ chime: e.target.checked })}
        />
      </label>

      <label className="panel-row cursor-pointer">
        <span>{t.notifications}</span>
        <input
          type="checkbox"
          checked={settings.notifications}
          onChange={(e) => void toggleNotifications(e.target.checked)}
          aria-describedby={notificationProblem ? `${id}-notif-hint` : undefined}
        />
      </label>
      {notificationProblem && (
        <p id={`${id}-notif-hint`} className="panel-hint" role="status">
          {notificationProblem === "denied" ? t.notificationsDenied : t.notificationsUnsupported}
        </p>
      )}
      <p className="panel-hint">{t.shortcuts}</p>
    </Panel>
  );
}
